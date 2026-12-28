package sh.gratis.dolist

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

/** Home-screen widget: one button that opens the add sheet (AddActivity). One cell wide it's just the plus. */
class AddWidget : AppWidgetProvider() {

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) = ids.forEach { draw(context, manager, it) }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) = draw(context, manager, id)

  private fun draw(context: Context, manager: AppWidgetManager, id: Int) {

    val open = Intent(context, AddActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val tap = PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    // 0 = the launcher doesn't say: show the words, they shorten themselves
    val width = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
    val narrow = width in 1 until ROOM_FOR_WORDS

    manager.updateAppWidget(id, RemoteViews(context.packageName, R.layout.add_widget).apply {
      setOnClickPendingIntent(R.id.add_widget, tap)
      setViewVisibility(R.id.add_widget_words, if (narrow) View.GONE else View.VISIBLE)
    })
  }

  private companion object {
    const val ROOM_FOR_WORDS = 110 // dp
  }
}
