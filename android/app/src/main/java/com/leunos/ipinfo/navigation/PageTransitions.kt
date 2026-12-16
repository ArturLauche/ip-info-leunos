package com.leunos.ipinfo.navigation

import android.animation.ValueAnimator
import android.app.Activity
import android.os.Build
import com.leunos.ipinfo.R

/**
 * Keep Android in charge of the window pair, its duration scale, and predictive Back.
 * Re-read Remove animations on resume, including when a previous activity is brought forward.
 */
internal fun Activity.applyPageTransitions() {
    val animate = ValueAnimator.areAnimatorsEnabled()
    window.setWindowAnimations(if (animate) R.style.Animation_IPInfo_Page else R.style.Animation_IPInfo_Immediate)
    if (Build.VERSION.SDK_INT >= 34) {
        overrideActivityTransition(
            Activity.OVERRIDE_TRANSITION_OPEN,
            if (animate) R.anim.page_enter else 0,
            if (animate) R.anim.page_hold else 0,
        )
        overrideActivityTransition(
            Activity.OVERRIDE_TRANSITION_CLOSE,
            if (animate) R.anim.page_hold else 0,
            if (animate) R.anim.page_exit else 0,
        )
    }
}
