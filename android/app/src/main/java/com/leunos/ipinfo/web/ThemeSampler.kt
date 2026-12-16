package com.leunos.ipinfo.web

import kotlin.math.pow

private const val BLACK = 0xFF000000.toInt()
private const val WHITE = 0xFFFFFFFF.toInt()

// WCAG relative luminance for the opaque sRGB colours returned by parse().
private fun luminance(argb: Int): Double {
    fun linear(channel: Int): Double {
        val value = (channel and 0xFF) / 255.0
        return if (value <= 0.04045) value / 12.92 else ((value + 0.055) / 1.055).pow(2.4)
    }
    return 0.2126 * linear(argb shr 16) + 0.7152 * linear(argb shr 8) + 0.0722 * linear(argb)
}

internal fun contrastRatio(a: Int, b: Int): Double {
    val first = luminance(a)
    val second = luminance(b)
    return (maxOf(first, second) + 0.05) / (minOf(first, second) + 0.05)
}

/**
 * Reads the website's rendered background colour (a one-way native-to-page query: no bridge, nothing
 * is exposed to the page) so the native chrome and system bars can match the site's theme, which the
 * user switches inside the website.
 */
object ThemeSampler {
    /** Resolves any CSS colour syntax (including oklch) to sRGB through a 1x1 canvas. Returns "r,g,b,a". */
    const val SCRIPT = """(function(){try{
var p=function(v){var k=document.createElement('canvas');k.width=1;k.height=1;var x=k.getContext('2d');
x.fillStyle='#000';x.fillStyle=v;x.clearRect(0,0,1,1);x.fillRect(0,0,1,1);var d=x.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]];};
var b=document.body?getComputedStyle(document.body).backgroundColor:'';var a=b?p(b):[0,0,0,0];
if(a[3]===0){a=p(getComputedStyle(document.documentElement).backgroundColor);}
return a.join(',');}catch(e){return '';}})()"""

    /** Parses the value returned by `evaluateJavascript` (a JSON string such as `"10,10,10,255"`). */
    fun parse(jsResult: String?): Int? {
        val text = jsResult?.trim()?.removeSurrounding("\"") ?: return null
        val parts = text.split(',').map { it.trim().toIntOrNull() ?: return null }
        if (parts.size != 4 || parts.any { it !in 0..255 } || parts[3] == 0) return null
        return (0xFF shl 24) or (parts[0] shl 16) or (parts[1] shl 8) or parts[2]
    }

    fun isLight(argb: Int): Boolean = contrastRatio(argb, BLACK) >= contrastRatio(argb, WHITE)
}

/** Neutral palette mirroring the website's light and dark tokens (see app/globals.css). */
data class ChromePalette(
    val background: Int,
    val foreground: Int,
    val muted: Int,
    val primary: Int,
    val onPrimary: Int,
    val border: Int,
    val isLight: Boolean,
) {
    companion object {
        private const val LIGHT_FOREGROUND = 0xFF171717.toInt()
        private const val DARK_FOREGROUND = 0xFFEDEDED.toInt()

        fun forBackground(background: Int): ChromePalette {
            val light = ThemeSampler.isLight(background)
            // Keep the site tokens where possible. The higher-contrast of black and
            // white always reaches 4.5:1, even where neither foreground token does.
            fun readable(token: Int, fallback: Int) =
                if (contrastRatio(token, background) >= 4.5) token else fallback

            val foreground = if (light) readable(LIGHT_FOREGROUND, BLACK) else readable(DARK_FOREGROUND, WHITE)
            return ChromePalette(
                background = background,
                foreground = foreground,
                muted = readable(if (light) 0xFF606060.toInt() else 0xFFA6A6A6.toInt(), foreground),
                primary = foreground,
                onPrimary = if (light) WHITE else DEFAULT_BACKGROUND,
                border = if (light) 0xFFE5E5E5.toInt() else 0xFF2B2B2B.toInt(),
                isLight = light,
            )
        }

        /** The website's default theme is dark. */
        val DEFAULT_BACKGROUND: Int = 0xFF0A0A0A.toInt()
    }
}
