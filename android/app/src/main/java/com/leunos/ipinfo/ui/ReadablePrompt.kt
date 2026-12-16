package com.leunos.ipinfo.ui

import android.content.DialogInterface
import android.view.View
import android.widget.ScrollView
import androidx.appcompat.app.AlertDialog
import androidx.core.view.doOnLayout
import com.google.android.material.dialog.MaterialAlertDialogBuilder
import com.leunos.ipinfo.R

/** Keep both choices and a readable part of the explanation in view. */
internal fun MaterialAlertDialogBuilder.showPrompt(): AlertDialog {
    val resources = context.resources
    // At 480dp Material jumps from 10dp to 80dp margins, squeezing out the entire message.
    if (resources.configuration.run { screenHeightDp in 480 until 600 && fontScale >= 1.3f }) {
        val inset = resources.getDimensionPixelSize(R.dimen.panel_inset)
        setBackgroundInsetTop(inset)
        setBackgroundInsetBottom(inset)
    }

    val dialog = show()
    // A stacked Material button bar reserves only a peek of its second action.
    val actions = dialog.getButton(DialogInterface.BUTTON_POSITIVE)?.parent as? View ?: return dialog
    val viewport = actions.parent as? ScrollView ?: return dialog
    val panel = viewport.parent as? View ?: return dialog
    viewport.doOnLayout {
        val needed = minOf(actions.measuredHeight, panel.measuredHeight / 2)
        if (needed > viewport.height) viewport.post { viewport.minimumHeight = needed }
    }
    return dialog
}
