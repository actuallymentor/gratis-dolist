const { withMainActivity } = require( 'expo/config-plugins' )

// Android apps share a page as its link (EXTRA_TEXT) with the page's title beside it (EXTRA_SUBJECT), which expo-sharing
// doesn't read. Put the title on the first line before it looks: that's how our share reader takes a title
const CODE = `
  private fun withTitle(intent: android.content.Intent?) {
    if (intent?.action != android.content.Intent.ACTION_SEND) return
    val title = intent.getStringExtra(android.content.Intent.EXTRA_SUBJECT)?.trim().orEmpty()
    val text = intent.getCharSequenceExtra(android.content.Intent.EXTRA_TEXT)?.toString().orEmpty()
    if (title.isEmpty() || text.startsWith(title)) return
    intent.putExtra(android.content.Intent.EXTRA_TEXT, "$title\\n$text")
  }

  override fun onNewIntent(intent: android.content.Intent) {
    withTitle(intent)
    super.onNewIntent(intent)
  }
`

module.exports = config => withMainActivity( config, activity => {
    const { contents } = activity.modResults
    const with_code = contents.replace( /class MainActivity : ReactActivity\(\) \{\n/, match => `${ match }${ CODE }` )
    const called = with_code.replace( /(\n\s*)super\.onCreate\(/, `$1withTitle(intent)$1super.onCreate(` )
    if( with_code === contents || called === with_code ) throw new Error( `Expo's MainActivity changed: shared titles couldn't be added` )
    activity.modResults.contents = called
    return activity
} )
