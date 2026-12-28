package sh.gratis.dolist

import android.graphics.Rect
import android.graphics.Typeface
import android.os.Bundle
import android.os.SystemClock
import android.text.Spanned
import android.text.TextPaint
import android.text.style.BackgroundColorSpan
import android.text.style.CharacterStyle
import android.text.style.ForegroundColorSpan
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.children
import androidx.core.widget.doAfterTextChanged

import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.views.textinput.ReactEditText

import expo.modules.ReactActivityDelegateWrapper

/**
 * The widget's add sheet, over whatever is on screen. Its content is the app's own (src/components/pages/AddScreen.jsx).
 * That takes a second to load when Dolist wasn't running, so a plain look-alike opens at once, keyboard up.
 *
 * Its field stays the one you type in, also once the real sheet is there: moving the keyboard to another field loses the
 * letters pressed meanwhile. So it lies over the real field, passes on every change and takes over its colors. The real
 * field only takes over when you touch the rest of the sheet, whose buttons insert at its cursor.
 */
class AddActivity : ReactActivity() {

  private lateinit var app: FrameLayout
  private lateinit var starter: View
  private lateinit var early: EditText
  private var real: ReactEditText? = null
  private var colors: List<Color>? = null
  private var done_early = false
  private var opened = 0L

  override fun getMainComponentName(): String = "add"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    ReactActivityDelegateWrapper(this, BuildConfig.IS_NEW_ARCHITECTURE_ENABLED, object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {})

  override fun onCreate(savedInstanceState: Bundle?) {

    // The starter comes first: React Native fills its place in setContentView below, now or in a moment
    val sheet = layoutInflater.inflate(R.layout.add_sheet, null)
    app = sheet.findViewById(R.id.add_app)
    starter = sheet.findViewById(R.id.add_starter)
    early = sheet.findViewById(R.id.add_early)
    opened = SystemClock.uptimeMillis()
    super.onCreate(null)
    super.setContentView(sheet)
    WindowCompat.setDecorFitsSystemWindows(window, false)

    // Sheet.jsx's widest, for tablets and landscape
    val widest = (560 * resources.displayMetrics.density).toInt()
    starter.layoutParams = starter.layoutParams.apply { if (resources.displayMetrics.widthPixels > widest) width = widest }

    early.typeface = Typeface.createFromAsset(assets, "fonts/Nunito-Medium.ttf")

    // Left before Dolist was there to keep it as a draft
    early.setText(getPreferences(MODE_PRIVATE).getString(TYPED, ""))
    early.setSelection(early.length())
    early.doAfterTextChanged {
      done_early = false
      colors = null // an edit can change them
      pass_on()
    }
    early.setOnEditorActionListener { _, action, key ->
      val enter = action == EditorInfo.IME_NULL && key?.action == KeyEvent.ACTION_DOWN // a real keyboard's
      if (action == EditorInfo.IME_ACTION_DONE || enter) real?.onEditorAction(EditorInfo.IME_ACTION_DONE) ?: run { done_early = early.text.isNotBlank() }
      true
    }
    early.requestFocus()
    sheet.findViewById<View>(R.id.add_backdrop).setOnClickListener { finish() }
    sheet.findViewById<View>(R.id.add_backdrop).apply { alpha = 0f }.animate().alpha(1f).setDuration(RISE)
    starter.apply { translationY = 40 * resources.displayMetrics.density }.animate().translationY(0f).setDuration(RISE)

    // Everything stands on the keyboard. Without one, the panel runs on under the system bar
    ViewCompat.setOnApplyWindowInsetsListener(sheet.findViewById(R.id.add_content)) { content, insets ->
      val keyboard = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      content.setPadding(0, 0, 0, keyboard)
      starter.setPadding(0, 0, 0, if (keyboard > 0) 0 else insets.getInsets(WindowInsetsCompat.Type.systemBars()).bottom)
      insets
    }

    // Before each frame: React Native places its views without telling the layout listeners
    app.viewTreeObserver.addOnPreDrawListener {
      if (starter.visibility == View.VISIBLE) (real ?: find_field(app)?.also(::uncover))?.let(::follow)
      true
    }
    app.viewTreeObserver.addOnGlobalFocusChangeListener { _, focused ->
      if (focused !== real || focused == null) return@addOnGlobalFocusChangeListener
      starter.visibility = View.GONE
      focused.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
    }
  }

  // React Native's own view goes under the starter instead of replacing it
  override fun setContentView(view: View) {
    app.addView(view, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
  }

  private fun find_field(view: View): ReactEditText? = when (view) {
    is ReactEditText -> view.takeIf { it.height > 0 }
    is ViewGroup -> view.children.firstNotNullOfOrNull(::find_field)
    else -> null
  }

  // The real sheet is there: show it, with only the plain field left above it
  private fun uncover(field: ReactEditText) {
    real = field
    getPreferences(MODE_PRIVATE).edit().remove(TYPED).apply()
    field.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO // screen readers get one field, not two
    starter.background = null
    starter.isClickable = false
    val box = findViewById<View>(R.id.add_box)
    box.background = null

    // Room to follow the real field up without being cut off
    listOf(starter, box).forEach { it.layoutParams = it.layoutParams.apply { height = ViewGroup.LayoutParams.MATCH_PARENT } }
    findViewById<View>(R.id.add_grip).visibility = View.INVISIBLE
    findViewById<View>(R.id.add_mark).visibility = View.INVISIBLE

    // Colors again: the app's own light or dark setting only counts once it runs
    early.setBackgroundColor(getColor(R.color.add_surface))
    early.setTextColor(getColor(R.color.add_text))
    early.setHintTextColor(getColor(R.color.add_faint))

    // An unsent draft goes first. That's an edit, so an early Done is off: nothing is sent unseen
    val draft = field.text?.toString().orEmpty()
    if (draft.isNotEmpty()) early.text.insert(0, if (draft.endsWith(" ") || early.text.isEmpty()) draft else "$draft ")
    pass_on()
    if (done_early) field.post { if (done_early) field.onEditorAction(EditorInfo.IME_ACTION_DONE) }
  }

  // Only the letters that changed: the rest keeps its colors until the app has read the new text
  private fun pass_on() {
    val text = real?.text ?: return
    val typed = early.text.toString()
    if (text.toString() == typed) return
    val start = text.commonPrefixWith(typed).length
    val end = text.drop(start).commonSuffixWith(typed.drop(start)).length
    text.replace(start, text.length - end, typed.substring(start, typed.length - end))
  }

  override fun onPause() {
    super.onPause()
    if (real == null) getPreferences(MODE_PRIVATE).edit().putString(TYPED, early.text.toString()).apply()
  }

  // Exactly over the real field, which moves up as chips appear, and in its colors
  private fun follow(field: ReactEditText) {
    if (early.width != field.width || early.height != field.height)
      early.layoutParams = early.layoutParams.apply { width = field.width; height = field.height; (this as LinearLayout.LayoutParams).weight = 0f }
    val (x, y) = IntArray(2).also(field::getLocationInWindow)
    val (my_x, my_y) = IntArray(2).also(early::getLocationInWindow)
    early.translationX += x - my_x
    early.translationY += y - my_y

    val text = field.text ?: return
    if (text.toString() != early.text.toString()) {

      // The app emptied its field: the task is added, and must not come back with the next letter
      if (text.isEmpty()) early.text.clear()
      return
    }
    val wanted = text.getSpans(0, text.length, CharacterStyle::class.java).mapNotNull { span ->
      val at = text.getSpanStart(span) to text.getSpanEnd(span)
      when (span) {
        is ForegroundColorSpan -> Color(at, ink = span.foregroundColor)
        is BackgroundColorSpan -> Color(at, paper = span.backgroundColor)
        else -> null
      }
    }
    if (wanted == colors) return
    early.text.getSpans(0, early.length(), Copied::class.java).forEach(early.text::removeSpan)
    wanted.forEach { early.text.setSpan(Copied(it), it.at.first, it.at.second, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE) }
    colors = wanted
  }

  private data class Color(val at: Pair<Int, Int>, val ink: Int? = null, val paper: Int? = null)
  private class Copied(val color: Color) : CharacterStyle() {
    override fun updateDrawState(paint: TextPaint) {
      color.ink?.let { paint.color = it }
      color.paper?.let { paint.bgColor = it }
    }
  }

  override fun dispatchTouchEvent(event: MotionEvent): Boolean {

    // The second tap of a double tap on the widget would land beside the sheet and close it
    if (SystemClock.uptimeMillis() - opened < DOUBLE_TAP) return true

    val on_field = Rect().also(early::getGlobalVisibleRect).contains(event.x.toInt(), event.y.toInt())
    if (event.action == MotionEvent.ACTION_DOWN && starter.visibility == View.VISIBLE && !on_field) real?.let(::take_over)
    return super.dispatchTouchEvent(event)
  }

  private fun take_over(field: ReactEditText) {
    field.setSelection(early.selectionStart.coerceIn(0, field.length()), early.selectionEnd.coerceIn(0, field.length()))
    field.requestFocusFromJS()
  }

  // Straight back to the home screen. The app must not hear of it: it would go back a page behind the sheet
  @Deprecated("Android's name for it")
  override fun onBackPressed() = finish()
  override fun invokeDefaultOnBackPressed() = finish()

  private companion object {
    const val TYPED = "typed"
    const val RISE = 180L
    const val DOUBLE_TAP = 500L
  }
}
