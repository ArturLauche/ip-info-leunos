package com.leunos.ipinfo.diagnostics

import android.graphics.Typeface
import android.graphics.text.LineBreaker
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.core.view.isVisible
import androidx.recyclerview.widget.DiffUtil
import androidx.recyclerview.widget.ListAdapter
import androidx.recyclerview.widget.RecyclerView
import com.leunos.ipinfo.R
import com.leunos.ipinfo.databinding.ItemDiagFieldBinding
import com.leunos.ipinfo.databinding.ItemDiagHeaderBinding
import com.leunos.ipinfo.databinding.ItemDiagNoticeBinding
import com.leunos.ipinfo.databinding.ItemDiagStatusBinding
import com.leunos.ipinfo.diagnostics.DiagnosticsRow.Field.Presentation

class DiagnosticsAdapter(
    private val onCopy: (DiagnosticsRow.Field) -> Unit,
    private val onNoticeAction: (NoticeAction) -> Unit,
) : ListAdapter<DiagnosticsRow, RecyclerView.ViewHolder>(Diff) {

    init {
        stateRestorationPolicy = StateRestorationPolicy.PREVENT_WHEN_EMPTY
    }

    override fun getItemViewType(position: Int): Int = when (val row = getItem(position)) {
        DiagnosticsRow.Intro -> TYPE_INTRO
        is DiagnosticsRow.Header -> TYPE_HEADER
        is DiagnosticsRow.Field -> if (row.presentation == Presentation.STATUS) TYPE_STATUS else TYPE_FIELD
        is DiagnosticsRow.Notice -> TYPE_NOTICE
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): RecyclerView.ViewHolder {
        val inflater = LayoutInflater.from(parent.context)
        return when (viewType) {
            TYPE_INTRO -> object : RecyclerView.ViewHolder(inflater.inflate(R.layout.item_diag_intro, parent, false)) {}
            TYPE_HEADER -> HeaderHolder(ItemDiagHeaderBinding.inflate(inflater, parent, false))
            TYPE_STATUS -> StatusHolder(ItemDiagStatusBinding.inflate(inflater, parent, false))
            TYPE_FIELD -> FieldHolder(ItemDiagFieldBinding.inflate(inflater, parent, false))
            else -> NoticeHolder(ItemDiagNoticeBinding.inflate(inflater, parent, false))
        }
    }

    override fun onBindViewHolder(holder: RecyclerView.ViewHolder, position: Int) {
        when (val row = getItem(position)) {
            DiagnosticsRow.Intro -> Unit
            is DiagnosticsRow.Header -> (holder as HeaderHolder).binding.title.apply {
                text = row.title
                setCompoundDrawablesRelativeWithIntrinsicBounds(row.icon, 0, 0, 0)
            }
            is DiagnosticsRow.Field -> if (holder is StatusHolder) {
                holder.binding.label.text = row.label
                holder.binding.value.text = row.value
            } else {
                (holder as FieldHolder).bind(row)
            }
            is DiagnosticsRow.Notice -> (holder as NoticeHolder).bind(row)
        }
    }

    private class HeaderHolder(val binding: ItemDiagHeaderBinding) : RecyclerView.ViewHolder(binding.root)

    private class StatusHolder(val binding: ItemDiagStatusBinding) : RecyclerView.ViewHolder(binding.root)

    private inner class FieldHolder(val binding: ItemDiagFieldBinding) : RecyclerView.ViewHolder(binding.root) {
        private val bodyTypeface = binding.value.typeface
        private val bodyDirection = binding.value.textDirection
        private val bodyBreaks = binding.value.breakStrategy

        fun bind(row: DiagnosticsRow.Field) {
            val address = row.presentation == Presentation.ADDRESS
            val identifier = address || row.presentation == Presentation.IDENTIFIER
            binding.value.typeface = if (identifier) Typeface.MONOSPACE else bodyTypeface
            binding.value.textDirection = if (identifier) View.TEXT_DIRECTION_LTR else bodyDirection
            binding.value.breakStrategy = if (address) LineBreaker.BREAK_STRATEGY_BALANCED else bodyBreaks
            binding.label.text = row.label
            binding.value.text = if (address) addressText(row.value) else row.value
            val color = if (row.unavailable) R.color.brand_muted_foreground else R.color.brand_foreground
            binding.value.setTextColor(binding.root.context.getColor(color))
            val copyable = row.copyText != null
            binding.copyIcon.isVisible = copyable
            binding.root.minimumHeight = if (copyable) binding.root.resources.getDimensionPixelSize(R.dimen.copy_row_height) else 0
            binding.root.setOnClickListener(if (copyable) View.OnClickListener { onCopy(row) } else null)
            binding.root.isClickable = copyable
            binding.root.isFocusable = copyable
            binding.root.contentDescription = if (copyable) {
                binding.root.context.getString(R.string.diag_copy_description, row.label, row.value)
            } else {
                null
            }
        }
    }

    private inner class NoticeHolder(val binding: ItemDiagNoticeBinding) : RecyclerView.ViewHolder(binding.root) {
        fun bind(row: DiagnosticsRow.Notice) {
            binding.text.text = row.text
            val action = row.action
            binding.action.isVisible = action != null && row.actionLabel != null
            binding.action.text = row.actionLabel
            binding.action.setOnClickListener { action?.let(onNoticeAction) }
        }
    }

    private object Diff : DiffUtil.ItemCallback<DiagnosticsRow>() {
        override fun areItemsTheSame(oldItem: DiagnosticsRow, newItem: DiagnosticsRow) = oldItem.id == newItem.id
        override fun areContentsTheSame(oldItem: DiagnosticsRow, newItem: DiagnosticsRow) = oldItem == newItem
    }

    private companion object {
        const val TYPE_HEADER = 0
        const val TYPE_FIELD = 1
        const val TYPE_NOTICE = 2
        const val TYPE_STATUS = 3
        const val TYPE_INTRO = 4
    }
}
