package com.leunos.ipinfo.web

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ThemeSamplerTest {
    @Test
    fun parsesTheJavascriptResultIntoOpaqueArgb() {
        assertEquals(0xFF0A0A0A.toInt(), ThemeSampler.parse("\"10,10,10,255\""))
        assertEquals(0xFFFFFFFF.toInt(), ThemeSampler.parse("\"255,255,255,255\""))
        assertEquals(0xFF123456.toInt(), ThemeSampler.parse("18,52,86,255"))
    }

    @Test
    fun rejectsEmptyTransparentAndMalformedResults() {
        listOf(null, "null", "\"\"", "\"0,0,0,0\"", "\"1,2,3\"", "\"a,b,c,d\"", "\"256,0,0,255\"", "\"-1,0,0,255\"", "\"1,2,3,4,5\"")
            .forEach { assertNull("'$it'", ThemeSampler.parse(it)) }
    }

    @Test
    fun classifiesLightAndDarkBackgrounds() {
        assertTrue(ThemeSampler.isLight(0xFFFFFFFF.toInt()))
        assertTrue(ThemeSampler.isLight(0xFFF5F5F5.toInt()))
        assertFalse(ThemeSampler.isLight(0xFF0A0A0A.toInt()))
        assertFalse(ThemeSampler.isLight(0xFF171717.toInt()))
    }

    @Test
    fun paletteMirrorsTheWebsiteTokens() {
        val dark = ChromePalette.forBackground(0xFF0A0A0A.toInt())
        assertEquals(0xFFEDEDED.toInt(), dark.foreground)
        assertEquals(0xFFEDEDED.toInt(), dark.primary)
        assertEquals(0xFFA6A6A6.toInt(), dark.muted)
        assertFalse(dark.isLight)
        val light = ChromePalette.forBackground(0xFFFFFFFF.toInt())
        assertEquals(0xFF171717.toInt(), light.foreground)
        assertEquals(0xFF171717.toInt(), light.primary)
        assertEquals(0xFF606060.toInt(), light.muted)
        assertTrue(light.isLight)
    }

    @Test
    fun contrastUsesLinearSrgb() {
        val black = 0xFF000000.toInt()
        assertEquals(21.0, contrastRatio(black, 0xFFFFFFFF.toInt()), 0.0001)
        assertEquals(5.3172, contrastRatio(0xFF808080.toInt(), black), 0.0001)
        assertEquals(5.252, contrastRatio(black, 0xFFFF0000.toInt()), 0.0001)
    }

    @Test
    fun paletteKeepsTextReadableOnSampledBackgrounds() {
        val greys = (0..255).map { 0xFF000000.toInt() or (it * 0x010101) }
        val saturated = listOf(0xFFFF0000, 0xFF00FF00, 0xFF0000FF, 0xFFFF00FF, 0xFF00FFFF, 0xFFFFFF00)
        for (background in greys + saturated.map { it.toInt() }) {
            val palette = ChromePalette.forBackground(background)
            assertEquals(background, palette.background)
            fun assertReadable(text: Int, surface: Int) {
                val ratio = contrastRatio(text, surface)
                assertTrue("Contrast $ratio for %08X on %08X".format(text, surface), ratio >= 4.5)
            }
            assertReadable(palette.foreground, background)
            assertReadable(palette.muted, background)
            assertReadable(palette.onPrimary, palette.primary)
            assertReadable(if (palette.isLight) 0xFF000000.toInt() else 0xFFFFFFFF.toInt(), background)
        }
    }

    @Test
    fun scriptIsAPureReadOnlyQuery() {
        assertTrue(ThemeSampler.SCRIPT.contains("getComputedStyle"))
        assertFalse(ThemeSampler.SCRIPT.contains("fetch"))
        assertFalse(ThemeSampler.SCRIPT.contains("XMLHttpRequest"))
    }
}
