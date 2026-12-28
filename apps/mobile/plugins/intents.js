const { withMainActivity } = require( 'expo/config-plugins' )

// What opens Dolist on Android: links, shares, shortcuts (hold the app's icon). Expo loses or misreads some of them.
//
// - Shares: apps send a page as its link (EXTRA_TEXT) with the page's title beside it (EXTRA_SUBJECT), which expo-sharing
//   doesn't read. Put the title on the first line: that's how our share reader takes a title
// - Shortcuts become the link they stand for, so there's one way in
// - An app that Android closed, or that's reopened from Recents, gets what it once started with again: dealt with, so drop it
// - What opens a closed app that still has its card in Recents comes before the screen listens, and would be lost: keep it
//   where starting JS looks for a link, and hand it over once the screen is there
const CODE = `
  private var early: android.content.Intent? = null

  private fun prepare(intent: android.content.Intent, restored: Boolean = false) {
    if (restored || intent.flags and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) {
      intent.action = android.content.Intent.ACTION_MAIN
      intent.data = null
      return
    }
    if (intent.action == "expo.modules.quickactions.SHORTCUT") {
      val shortcut = intent.getParcelableExtra<android.os.PersistableBundle>("shortcut_data")
      intent.action = android.content.Intent.ACTION_VIEW
      intent.data = android.net.Uri.parse("dolist://app" + (shortcut?.getPersistableBundle("params")?.getString("href") ?: "/"))
    }
    if (intent.action == android.content.Intent.ACTION_SEND) {
      val title = intent.getStringExtra(android.content.Intent.EXTRA_SUBJECT)?.trim().orEmpty()
      val text = intent.getCharSequenceExtra(android.content.Intent.EXTRA_TEXT)?.toString().orEmpty()
      if (title.isNotEmpty() && !text.startsWith(title)) intent.putExtra(android.content.Intent.EXTRA_TEXT, "$title\\n$text")
    }
  }

  override fun onNewIntent(intent: android.content.Intent) {
    prepare(intent)
    if (reactDelegate != null) return super.onNewIntent(intent)
    setIntent(intent)
    early = intent
  }

  override fun onContentChanged() {
    super.onContentChanged()
    early?.let { super.onNewIntent(it) }
    early = null
  }
`

module.exports = config => withMainActivity( config, activity => {
    const { contents } = activity.modResults
    const with_code = contents.replace( /class MainActivity : ReactActivity\(\) \{\n/, match => `${ match }${ CODE }` )
    const called = with_code.replace( /(\n\s*)super\.onCreate\(/, `$1prepare(intent, savedInstanceState != null)$1super.onCreate(` )
    if( with_code === contents || called === with_code ) throw new Error( `Expo's MainActivity changed: links, shares and shortcuts couldn't be fixed` )
    activity.modResults.contents = called
    return activity
} )
