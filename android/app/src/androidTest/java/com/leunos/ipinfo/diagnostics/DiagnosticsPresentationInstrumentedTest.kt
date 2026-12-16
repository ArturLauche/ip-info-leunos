package com.leunos.ipinfo.diagnostics

import android.content.res.Configuration
import android.text.Layout
import android.view.ContextThemeWrapper
import android.view.View
import android.widget.TextView
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.test.annotation.UiThreadTest
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.filters.SmallTest
import androidx.test.platform.app.InstrumentationRegistry
import com.leunos.ipinfo.R
import com.leunos.ipinfo.diagnostics.DiagnosticsRow.Field.Presentation
import com.leunos.ipinfo.diagnostics.model.AddressScope
import com.leunos.ipinfo.diagnostics.model.DiagnosticsItem
import com.leunos.ipinfo.diagnostics.model.DiagnosticsModel
import com.leunos.ipinfo.diagnostics.model.DiagnosticsSection
import com.leunos.ipinfo.diagnostics.model.FieldKey
import com.leunos.ipinfo.diagnostics.model.SectionId
import com.leunos.ipinfo.diagnostics.model.UnavailableReason
import com.leunos.ipinfo.diagnostics.model.Value
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
@SmallTest
class DiagnosticsPresentationInstrumentedTest {
    private fun context(locale: Locale, scale: Float = 1f): ContextThemeWrapper {
        val app = InstrumentationRegistry.getInstrumentation().targetContext
        val config = Configuration(app.resources.configuration).apply {
            setLocale(locale)
            fontScale = scale
            screenWidthDp = 320
        }
        return ContextThemeWrapper(app.createConfigurationContext(config), R.style.Theme_IPInfo)
    }

    private fun list(context: ContextThemeWrapper) =
        RecyclerView(context).apply { layoutManager = LinearLayoutManager(context) }

    private fun model(vararg fields: DiagnosticsItem.Field) =
        DiagnosticsModel(listOf(DiagnosticsSection(SectionId.OVERVIEW, fields.toList())), hasNetwork = true)

    @Test
    fun formatsSubMegabitEstimatesAndMissingTransportInTheDisplayLanguage() {
        val de = context(Locale.GERMAN)
        val presenter = DiagnosticsPresenter(de)
        assertEquals("≈ 0,512 Mbit/s", presenter.format(Value.Kbps(512)))
        val noTransport = model(DiagnosticsItem.Field(FieldKey.CONNECTION_TYPE, listOf(Value.OfTransports(emptyList()))))
        val row = presenter.rows(noTransport)[1] as DiagnosticsRow.Field
        assertTrue(row.unavailable)
        assertEquals(de.getString(R.string.unavailable_not_reported), row.value)
        assertEquals("≈ 0.512 Mbps", DiagnosticsPresenter(context(Locale.US)).format(Value.Kbps(512)))
    }

    @Test
    fun mixedScopesStayWithTheirOwnAddresses() {
        val presenter = DiagnosticsPresenter(context(Locale.US))
        val addresses = listOf(
            Value.Address("fe80::1", 64, AddressScope.LINK_LOCAL),
            Value.Address("2001:db8::1", 64, AddressScope.RESERVED),
        )
        val field = DiagnosticsItem.Field(FieldKey.LOCAL_IPV6, addresses)
        val row = presenter.rows(model(field))[1] as DiagnosticsRow.Field
        assertEquals(Presentation.ADDRESS, row.presentation)
        assertEquals(addresses.map(presenter::format), row.value.lines())
    }

    @Test
    @UiThreadTest
    fun narrowStatusRowsStayGroupedAndStackAtLargeFontSizes() {
        for (scale in listOf(1f, 2f)) {
            val de = context(Locale.GERMAN, scale)
            val adapter = DiagnosticsAdapter({}, {})
            val fields = model(DiagnosticsItem.Field(FieldKey.DATA_SAVER, listOf(Value.Flag(true))))
            adapter.submitList(DiagnosticsPresenter(de).rows(fields))
            val field = adapter.currentList[1] as DiagnosticsRow.Field
            assertEquals(if (scale == 1f) Presentation.STATUS else Presentation.TEXT, field.presentation)
            val holder = adapter.createViewHolder(list(de), adapter.getItemViewType(1))
            adapter.onBindViewHolder(holder, 1)
            val row = holder.itemView
            val width = (288 * de.resources.displayMetrics.density).toInt() // 320dp less the list insets
            row.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY), View.MeasureSpec.UNSPECIFIED)
            row.layout(0, 0, width, row.measuredHeight)
            val label = row.findViewById<TextView>(R.id.label)
            val value = row.findViewById<TextView>(R.id.value)
            assertTrue(label.width > 0 && value.right <= width)
            assertTrue(if (scale == 1f) label.right < value.left else label.bottom <= value.top)
            assertEquals("Ja", value.text.toString())
            assertTrue(row.isScreenReaderFocusable)
            assertFalse(row.isClickable)
        }
    }

    @Test
    @UiThreadTest
    fun recyclingAnIdentifierRemovesItsCopyActionAndDescription() {
        val en = context(Locale.US)
        val address = "2001:db8::1"
        val fields = model(
            DiagnosticsItem.Field(FieldKey.LOCAL_IPV6, listOf(Value.Address(address, 64, AddressScope.RESERVED)), copyText = address),
            DiagnosticsItem.Field(FieldKey.WIFI_SSID, listOf(Value.Unavailable(UnavailableReason.NOT_REPORTED))),
        )
        val copied = mutableListOf<String?>()
        val adapter = DiagnosticsAdapter({ copied.add(it.copyText) }, {})
        adapter.submitList(DiagnosticsPresenter(en).rows(fields))
        val holder = adapter.createViewHolder(list(en), adapter.getItemViewType(1))
        adapter.onBindViewHolder(holder, 1)
        val row = holder.itemView
        val value = row.findViewById<TextView>(R.id.value)
        assertEquals("$address/64", value.text.toString())
        assertEquals(Layout.BREAK_STRATEGY_BALANCED, value.breakStrategy)
        assertTrue(row.findViewById<TextView>(R.id.label).text.contains(en.getString(R.string.scope_reserved)))
        assertTrue(row.performClick())
        assertEquals(View.TEXT_DIRECTION_LTR, row.findViewById<TextView>(R.id.value).textDirection)
        assertTrue(row.contentDescription?.contains(address) == true)
        adapter.onBindViewHolder(holder, 2)
        assertEquals(Layout.BREAK_STRATEGY_SIMPLE, value.breakStrategy)
        assertFalse(row.isClickable)
        assertFalse(row.performClick())
        assertNull(row.contentDescription)
        assertEquals(View.GONE, row.findViewById<View>(R.id.copy_icon).visibility)
        assertEquals(listOf(address), copied)
    }
}
