package com.leunos.ipinfo.ui

import android.content.Context
import android.text.Layout
import android.util.AttributeSet
import android.widget.LinearLayout
import android.widget.TextView
import kotlin.math.ceil
import kotlin.math.roundToInt

/** A label and its value, end-aligned until either would wrap. Never truncate a reading. */
class DetailRow(context: Context, attrs: AttributeSet) : LinearLayout(context, attrs) {
    private val gap = (12 * resources.displayMetrics.density).roundToInt()
    private val stackedGap = (2 * resources.displayMetrics.density).roundToInt()

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        val label = getChildAt(0) as TextView
        val value = getChildAt(1) as TextView
        val available = MeasureSpec.getSize(widthMeasureSpec) - paddingLeft - paddingRight
        val stack = resources.configuration.fontScale >= 1.5f ||
            '\n' in value.text || label.naturalWidth() + gap + value.naturalWidth() > available

        orientation = if (stack) VERTICAL else HORIZONTAL
        (label.layoutParams as LayoutParams).apply {
            width = if (stack) LayoutParams.MATCH_PARENT else 0
            weight = if (stack) 0f else 1f
        }
        (value.layoutParams as LayoutParams).apply {
            marginStart = if (stack) 0 else gap
            topMargin = if (stack) stackedGap else 0
            resolveLayoutDirection(this@DetailRow.layoutDirection)
        }
        super.onMeasure(widthMeasureSpec, heightMeasureSpec)
    }

    private fun TextView.naturalWidth() =
        ceil(Layout.getDesiredWidth(text, paint)).toInt() + compoundPaddingLeft + compoundPaddingRight
}
