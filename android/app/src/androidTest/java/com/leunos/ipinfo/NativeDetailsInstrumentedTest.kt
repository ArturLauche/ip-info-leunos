package com.leunos.ipinfo

import android.content.res.Configuration
import android.view.ContextThemeWrapper
import android.view.LayoutInflater
import android.view.View
import android.view.animation.AnimationUtils
import android.view.animation.Transformation
import android.widget.TextView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.test.annotation.UiThreadTest
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SmallTest
import androidx.test.platform.app.InstrumentationRegistry
import com.leunos.ipinfo.diagnostics.DiagnosticsAdapter
import com.leunos.ipinfo.diagnostics.DiagnosticsRow
import com.leunos.ipinfo.ui.DetailRow
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@SmallTest
class NativeDetailsInstrumentedTest {
    private fun context(scale: Float = 1f): ContextThemeWrapper {
        val app = InstrumentationRegistry.getInstrumentation().targetContext
        val config = Configuration(app.resources.configuration).apply {
            setLocale(Locale.GERMAN)
            fontScale = scale
            screenWidthDp = 320
        }
        return ContextThemeWrapper(app.createConfigurationContext(config), R.style.Theme_IPInfo)
    }

    private fun View.fit(widthDp: Int) {
        val widthPx = (widthDp * resources.displayMetrics.density).toInt()
        measure(View.MeasureSpec.makeMeasureSpec(widthPx, View.MeasureSpec.EXACTLY), View.MeasureSpec.UNSPECIFIED)
        layout(0, 0, widthPx, measuredHeight)
    }

    @Test
    @UiThreadTest
    fun detailRowsReflowOnResizeAndFontScaleWithoutTruncatingValues() {
        for (scale in listOf(1f, 2f)) {
            val context = context(scale)
            val inflater = LayoutInflater.from(context)
            val pages = listOf(
                R.layout.activity_about to R.id.application_id_value,
                R.layout.activity_settings to R.id.installed_version,
            )
            for ((page, id) in pages) {
                val value = inflater.inflate(page, null).findViewById<TextView>(id)
                val row = value.parent as DetailRow
                val label = row.getChildAt(0)
                value.text = "1.0"
                row.fit(256)
                assertTrue(if (scale == 1f) label.right < value.left else label.bottom <= value.top)
                value.text = "com.example." + "a".repeat(75)
                row.fit(256)
                assertTrue(label.bottom <= value.top)
                assertTrue(value.lineCount > 1)
                assertEquals(value.length(), value.layout.getLineEnd(value.lineCount - 1))
                assertEquals(0, value.layout.getEllipsisCount(value.lineCount - 1))
                value.text = "1.0"
                row.fit(600)
                assertTrue(if (scale == 1f) label.right < value.left else label.bottom <= value.top)
            }
        }
    }

    @Test
    @UiThreadTest
    fun multilineAddressesStayReadableAndCopyTheOriginalText() {
        val context = context(2f)
        val address = "2001:db8:fedc:8967:3210:1234:5678:abcd"
        val source = "$address\n2001:db8::1"
        val display = "$address/64\n2001:db8::1/64"
        val field = DiagnosticsRow.Field(
            "example", "Lokale IPv6", display, false, source, true, DiagnosticsRow.Field.Presentation.IDENTIFIER,
        )
        var copied: String? = null
        val adapter = DiagnosticsAdapter({ copied = it.copyText }, {})
        adapter.submitList(listOf(field))
        val parent = RecyclerView(context).apply { layoutManager = LinearLayoutManager(context) }
        val holder = adapter.createViewHolder(parent, adapter.getItemViewType(0))
        adapter.onBindViewHolder(holder, 0)
        holder.itemView.apply {
            fit(288)
            val label = findViewById<TextView>(R.id.label)
            val value = findViewById<TextView>(R.id.value)
            assertTrue(label.bottom <= value.top)
            assertTrue(value.lineCount >= 3)
            assertEquals(display.length, value.layout.getLineEnd(value.lineCount - 1))
            assertTrue(height >= 48 * resources.displayMetrics.density)
            assertTrue(isScreenReaderFocusable)
            assertTrue(performClick())
            assertEquals(source, copied)
        }
    }

    @Test
    fun pageStylesCoverReturnNavigationAndTheImmediateVariantDisablesMotion() {
        val context = context()
        val transitions = mapOf(
            android.R.attr.activityOpenEnterAnimation to R.anim.page_enter,
            android.R.attr.activityOpenExitAnimation to R.anim.page_hold,
            android.R.attr.activityCloseEnterAnimation to R.anim.page_hold,
            android.R.attr.activityCloseExitAnimation to R.anim.page_exit,
        )
        for ((attribute, animation) in transitions) {
            fun resolve(style: Int): Int {
                val values = context.obtainStyledAttributes(style, intArrayOf(attribute))
                return try {
                    values.getResourceId(0, 0)
                } finally {
                    values.recycle()
                }
            }
            assertEquals(animation, resolve(R.style.Animation_IPInfo_Page))
            assertEquals(0, resolve(R.style.Animation_IPInfo_Immediate))
        }
    }

    @Test
    @UiThreadTest
    fun pageTransitionKeepsTheUnderlayOpaqueAndNeverMovesTheBar() {
        val context = context()
        val enter = AnimationUtils.loadAnimation(context, R.anim.page_enter)
        val hold = AnimationUtils.loadAnimation(context, R.anim.page_hold)
        val exit = AnimationUtils.loadAnimation(context, R.anim.page_exit)
        val transform = Transformation()
        for (animation in listOf(enter, hold, exit)) {
            animation.initialize(320, 700, 320, 700)
            animation.startTime = 0L
            assertTrue(animation.duration in 1L..180L)
        }
        for (ms in listOf(0L, 30L, 60L, 90L, 120L)) {
            hold.getTransformation(ms, transform)
            assertEquals(1f, transform.alpha, 0.001f)
            enter.getTransformation(ms, transform)
            assertTrue(transform.matrix.isIdentity)
            val incoming = transform.alpha
            exit.getTransformation(ms, transform)
            assertTrue(transform.matrix.isIdentity)
            assertEquals(1f, transform.alpha + incoming, 0.001f)
            if (ms == 0L) assertEquals(0f, incoming, 0.001f)
            if (ms == 120L) assertEquals(1f, incoming, 0.001f)
        }
    }
}
