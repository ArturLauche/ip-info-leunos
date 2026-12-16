package com.leunos.ipinfo.diagnostics

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import androidx.core.graphics.withClip
import androidx.core.view.children
import androidx.recyclerview.widget.RecyclerView
import com.leunos.ipinfo.R

/** One flat detail panel per section. The individual readings remain recyclable, live list items. */
internal class DiagnosticsPanels(context: Context, private val adapter: DiagnosticsAdapter) : RecyclerView.ItemDecoration() {
    private val radius = context.resources.getDimension(R.dimen.panel_radius)
    private val inset = context.resources.getDimension(R.dimen.panel_inset)
    private val line = context.resources.displayMetrics.density
    private val surface = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = context.getColor(R.color.brand_card) }
    private val border = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.brand_border)
        style = Paint.Style.STROKE
        strokeWidth = line
    }
    private val divider = Paint().apply { color = context.getColor(R.color.brand_rule) }

    override fun onDraw(canvas: Canvas, parent: RecyclerView, state: RecyclerView.State) {
        val rows = adapter.currentList
        for (child in parent.children) {
            val position = parent.getChildAdapterPosition(child)
            val row = rows.getOrNull(position) ?: continue
            if (row is DiagnosticsRow.Intro) continue

            val header = row is DiagnosticsRow.Header
            val last = position == rows.lastIndex || rows[position + 1] is DiagnosticsRow.Header
            val left = child.left.toFloat()
            val right = child.right.toFloat()
            val top = child.top.toFloat()
            val bottom = child.bottom.toFloat()
            // Clip each segment so only the real ends are rounded, even midway through a long section.
            canvas.withClip(left, top, right, bottom) {
                val start = if (header) top else top - radius * 2
                val end = if (last) bottom else bottom + radius * 2
                drawRoundRect(left, start, right, end, radius, radius, surface)
                val half = line / 2
                drawRoundRect(left + half, start + half, right - half, end - half, radius, radius, border)
                if (!last) {
                    if (header) drawRect(left, bottom - line, right, bottom, surfaceRule)
                    else drawRect(left + inset, bottom - line, right - inset, bottom, divider)
                }
            }
        }
    }

    private val surfaceRule = Paint().apply { color = context.getColor(R.color.brand_border) }
}
