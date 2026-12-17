package com.leunos.ipinfo.diagnostics

import android.graphics.Canvas
import android.graphics.Paint
import android.text.SpannableString
import android.text.Spanned
import android.text.style.ReplacementSpan
import kotlin.math.ceil

private val address = Regex("""(?m)^[0-9a-fA-F:.]+(?:/\d+)?(?=\s|$)""")
private val group = Regex("""[0-9a-fA-F]{1,4}(?:[.:]+|/\d+)?|::|/\d+""")

/** Keep octets and hextets together without putting invisible separators into the reading. */
internal fun addressText(value: String): CharSequence = SpannableString(value).apply {
    for (line in address.findAll(value)) {
        for (part in group.findAll(line.value)) {
            val start = line.range.first + part.range.first
            setSpan(AddressGroup(), start, start + part.value.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
    }
}

private class AddressGroup : ReplacementSpan() {
    override fun getSize(paint: Paint, text: CharSequence, start: Int, end: Int, fm: Paint.FontMetricsInt?): Int {
        if (fm != null) paint.getFontMetricsInt(fm)
        return ceil(paint.measureText(text, start, end)).toInt()
    }

    override fun draw(
        canvas: Canvas, text: CharSequence, start: Int, end: Int,
        x: Float, top: Int, y: Int, bottom: Int, paint: Paint,
    ) {
        canvas.drawText(text, start, end, x, y.toFloat(), paint)
    }
}
