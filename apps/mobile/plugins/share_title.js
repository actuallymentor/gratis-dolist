const { withMainActivity } = require( 'expo/config-plugins' )

// Android apps share a page as its link (EXTRA_TEXT) with the page's title beside it (EXTRA_SUBJECT), which expo-sharing
// doesn't read. Put the title on the first line before it looks: that's how our share reader takes a title.
// And Android hands an app that it killed, or that's reopened from Recents, the share it once started with: dealt with
// already, so drop it.
// A link or share that opens such a killed app comes before this screen listens, and would be lost: keep it where starting
// JS looks for a link, and hand it over once the screen is there
const CODE = `
  private fun prepareShare(intent: android.content.Intent?, restored: Boolean = false) {
    if (intent?.action != android.content.Intent.ACTION_SEND) return
    if (restored || intent.flags and android.content.Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) {
      intent.action = android.content.Intent.ACTION_MAIN
      return
    }
    val title = intent.getStringExtra(android.content.Intent.EXTRA_SUBJECT)?.trim().orEmpty()
    val text = intent.getCharSequenceExtra(android.content.Intent.EXTRA_TEXT)?.toString().orEmpty()
    if (title.isEmpty() || text.startsWith(title)) return
    intent.putExtra(android.content.Intent.EXTRA_TEXT, "$title\\n$text")
  }

  private var early: android.content.Intent? = null

  override fun onNewIntent(intent: android.content.Intent) {
    prepareShare(intent)
    setIntent(intent)
    if (reactDelegate == null) early = intent else super.onNewIntent(intent)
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
    const called = with_code.replace( /(\n\s*)super\.onCreate\(/, `$1prepareShare(intent, savedInstanceState != null)$1super.onCreate(` )
    if( with_code === contents || called === with_code ) throw new Error( `Expo's MainActivity changed: the share fixes couldn't be added` )
    activity.modResults.contents = called
    return activity
} )
