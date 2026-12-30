/*
 * Derived from WLED (https://github.com/wled/WLED), EUPL-1.2.
 *
 * WLED: Copyright (c) 2016-present Christian Schwinne and individual WLED contributors.
 * Licensed under the EUPL v. 1.2 or later.
 * FX.cpp, FX_fcn.cpp, FX.h: Copyright (c) 2016 Harm Aldick. Licensed under the EUPL v. 1.2 or later.
 * Adapted from code originally licensed under the MIT license.
 * FX_2Dfcn.cpp: Copyright (c) 2022 Blaz Kristan. Licensed under the EUPL v. 1.2 or later.
 *
 * Modifications Copyright (c) 2026 MeowScript LLC, licensed under EUPL-1.2.
 * Modified by MeowScript LLC in 2026, last modified on 2026-12-26.
 */

package fx

import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/** Strip effects added in WLED 16.1: Morse Code (221) and Xmas Twinkle (222). */
internal object JsFx161 : JsFxBatch {
    override val ids: IntArray = intArrayOf(221, 222)

    override fun run(id: Int, s: JsSimSegment): Boolean {
        when (id) {
            221 -> morseCode(s)
            222 -> xmasTwinkle(s)
            else -> return false
        }
        return true
    }

    // Binary tree of the Morse alphabet: the dot child of i is 2i, the dash child 2i + 1.
    private const val MORSE_TREE =
        "  ETIANMSURWDKGO" + "HVF L PJBXCYZQ  " + "54 3   2& +    1" + "6=/   ( 7   8 90" +
            "            ?   " + "     .    @   ' " + " -         ! )  " + "   ,    :"
    private const val MORSE_MAX_LEN = 1023
    private const val MORSE_WORD_GAP = 7
    private const val MORSE_TEXT = "I Love WLED!" // what a light shows when its segment has no name

    private class Morse(val punctuation: Boolean, val endOfMessage: Boolean) {
        val bits = BooleanArray(MORSE_MAX_LEN)
        var length = 0
        var words = 1

        private fun put(on: Boolean, count: Int) {
            repeat(count) { if (length < MORSE_MAX_LEN) bits[length++] = on }
        }

        private fun addChar(idx: Int) {
            var bit = Integer.highestOneBit(idx) shr 1
            while (bit != 0) {
                put(true, if (idx and bit != 0) 3 else 1)
                put(false, 1)
                bit = bit shr 1
            }
            put(false, 2)
        }

        init {
            for (c in MORSE_TEXT) {
                val ch = c.uppercaseChar()
                if (ch == ' ') { words++; put(false, 4); continue }
                if (!ch.isLetterOrDigit() && !punctuation) continue
                val idx = MORSE_TREE.indexOf(ch, 2)
                if (idx > 0) addChar(idx)
            }
            if (endOfMessage) addChar(42)
            put(false, MORSE_WORD_GAP + 4)
        }
    }

    private fun morseCode(s: JsSimSegment) {
        val segLen = s.vLength()
        if (segLen < 1) return
        var morse = s.state as? Morse
        if (s.call == 0 || morse == null || morse.punctuation != s.check2 || morse.endOfMessage != s.check3) {
            morse = Morse(s.check2, s.check3)
            s.state = morse
            s.aux0 = 0
        }
        val it = s.m.getNow() / (50 + (255 - s.speed) * 3)
        if (s.step != it) { s.aux0 = (s.aux0 + 1) and 0xFFFF; s.step = it }

        val length = morse.length
        val scroll = s.aux0 % length
        val hueStep = s.custom3
        if (s.check1) {
            for (i in 0 until segLen) {
                s.setPixelColor(i, if (morse.bits[scroll]) s.color_wheel((i * hueStep) and 0xFF) else 0)
            }
            return
        }
        s.fill(0)
        val wordSpacing = 255 / morse.words
        val cycle = s.palette > 0
        var word = 0
        var emptyRun = 0
        for (index in 0 until length) {
            if (!morse.bits[index]) {
                if (++emptyRun == MORSE_WORD_GAP) word++
                continue
            }
            emptyRun = 0
            var pixel = (index + length - scroll) % length
            while (pixel < segLen) {
                val pos = if (hueStep == 0) word * wordSpacing + (if (cycle) s.aux0 / 4 else 0)
                else pixel * hueStep + (if (cycle) s.aux0 else 0)
                s.setPixelColor(pixel, s.color_wheel(pos and 0xFF))
                pixel += length
            }
        }
    }

    private class Twinkles(val count: Int) {
        val nextEvent = IntArray(count)
        val colorIdx = IntArray(count)
        val on = BooleanArray(count)
        val cycleQ = IntArray(count)
    }

    private val TW_FAST = intArrayOf(23, 20, 12, 10, 6, 2, 2, 2, 5, 18)
    private val TW_SLOW = intArrayOf(0, 0, 0, 0, 0, 11, 14, 17, 24, 34)

    private fun rollCycle(m: JsSimMath, speed: Int): Int {
        val slow = 255 - speed
        val table = if (m.jsRandom8() < (slow - 192) * 4) TW_SLOW else TW_FAST
        var r = m.jsRandom8(100)
        var i = 0
        while (i < 9 && r >= table[i]) { r -= table[i]; i++ }
        return (1000 + slow * 35) * ((i shl 8) + m.jsRandom8()) / 204800
    }

    private fun xmasTwinkle(s: JsSimSegment) {
        val m = s.m
        val segLen = s.vLength()
        if (segLen < 1) return
        val count = max(1, segLen * s.intensity / 255)
        var lights = s.state as? Twinkles
        val init = s.call == 0 || lights == null || lights.count != count
        if (lights == null || init) { lights = Twinkles(count); s.state = lights }
        val speedChanged = s.aux1 != s.speed
        var interval = (m.getNow() - s.step).toInt()
        if (init || interval > 1500 || interval < 0) interval = 0

        val storedColor = s.check1 || s.custom2 == 255
        val spread = 256 + (count shr 2) * s.custom2
        val fade = s.custom3
        val rate = if (fade != 0) (interval * 12 + fade + 1) / (fade + 2) else 0
        val fadeOn = min(255, rate shl 2)
        val fadeOff = min(255, rate)
        if (init || fade == 0) s.fill(0)

        for (i in 0 until count) {
            if (init || speedChanged) lights.cycleQ[i] = rollCycle(m, s.speed)
            if (init) {
                lights.colorIdx[i] = m.jsRandom8()
                lights.nextEvent[i] = m.jsRandom16(200 + lights.cycleQ[i] * 80)
            }
            var t = lights.nextEvent[i] - interval
            if (t <= 0) {
                val on = !lights.on[i]
                lights.on[i] = on
                val minCycle = if (on) 100 else 500
                val scale = if (on) min(s.custom1, 128) else min(256 - s.custom1, 128)
                val delay = m.jsRandom16(minCycle, max(minCycle, ((200 + lights.cycleQ[i] * 80) * scale) shr 7))
                if (on && s.check1) lights.colorIdx[i] = m.jsRandom8()
                t += delay
                if (m.jsRandom16(20000) < delay) lights.cycleQ[i] = rollCycle(m, s.speed)
            }
            lights.nextEvent[i] = t

            val on = lights.on[i]
            if (on || fade != 0) {
                val px = i * segLen / count
                var col = if (on) s.ColorFromPalette(if (storedColor) lights.colorIdx[i] else (i * spread / count) and 0xFF) else 0
                if (fade != 0) col = m.color_blend(s.getPixelColor(px), col, if (on) fadeOn else fadeOff)
                s.setPixelColor(px, col)
            }
        }
        s.step = m.getNow()
        s.aux1 = s.speed
    }
}

/** Analog Clock 2D (220), added in WLED 16.1. Shows the phone's time; a light shows its own. */
internal object JsFx161Clock : JsFxBatch {
    override val ids: IntArray = intArrayOf(220)
    override val twoD: Boolean get() = true

    override fun run(id: Int, s: JsSimSegment): Boolean {
        if (id != 220) return false
        val c = java.util.Calendar.getInstance()
        draw(s, c.get(java.util.Calendar.HOUR), c.get(java.util.Calendar.MINUTE), c.get(java.util.Calendar.SECOND))
        return true
    }

    private const val DARK_GREY = 0x333333

    fun draw(s: JsSimSegment, hour: Int, minute: Int, second: Int) {
        val m = s.m
        val cx = (s.vWidth() - 1) / 2
        val cy = (s.vHeight() - 1) / 2
        val radius = min(cx, cy)
        if (radius < 1) return
        val soft = radius > 6 && s.check2

        s.fadeToBlackBy(240)
        circle(s, cx, cy, radius, soft)
        if (radius > 8) circle(s, cx, cy, radius - 1, soft)

        fun hand(degrees: Double, length: Int, color: Int) {
            val angle = m.radians(degrees - 90.0)
            val x = (cx + length * m.cos_t(angle)).toInt()
            val y = (cy + length * m.sin_t(angle)).toInt()
            if (soft) softLine(s, cx, cy, x, y, color) else s.drawLine(cx, cy, x, y, color)
        }
        if (s.check1) hand(6.0 * second, radius * 9 / 10, s.SEGCOLOR(2).takeIf { it != 0 } ?: 0x0000FF)
        hand(6.0 * (minute + second / 60.0), radius * 7 / 10, s.SEGCOLOR(1).takeIf { it != 0 } ?: 0x00FF00)
        hand(30.0 * (hour % 12 + minute / 60.0), radius / 2, s.SEGCOLOR(0).takeIf { it != 0 } ?: 0xFF0000)
    }

    private fun circle(s: JsSimSegment, cx: Int, cy: Int, radius: Int, soft: Boolean) {
        if (!soft) { s.drawCircle(cx, cy, radius, DARK_GREY); return }
        val m = s.m
        var x = 0
        var y = radius
        var oldFade = 0
        while (x < y) {
            val yf = sqrt((radius * radius - x * x).toDouble())
            val fade = (255 * (ceil(yf) - yf)).toInt()
            if (oldFade > fade) y--
            oldFade = fade
            for (i in 0 until 16) {
                val adj = if (i < 8) 0 else 1
                val dx = if (i and 1 != 0) -1 else 1
                val dy = if (i and 2 != 0) -1 else 1
                val swap = i and 4 != 0
                val px = cx + (if (swap) y - adj else x) * dx
                val py = cy + (if (swap) x else y - adj) * dy
                val old = s.getPixelColorXY(px, py)
                s.setPixelColorXY(px, py, if (adj == 1) m.color_blend(old, DARK_GREY, fade) else m.color_blend(DARK_GREY, old, fade))
            }
            x++
        }
    }

    private fun softLine(s: JsSimSegment, xa: Int, ya: Int, xb: Int, yb: Int, color: Int) {
        if (xa == xb && ya == yb) { s.setPixelColorXY(xa, ya, color); return }
        val steep = abs(yb - ya) > abs(xb - xa)
        var x0 = if (steep) ya else xa
        var y0 = if (steep) xa else ya
        var x1 = if (steep) yb else xb
        var y1 = if (steep) xb else yb
        if (x0 > x1) { val x = x0; x0 = x1; x1 = x; val y = y0; y0 = y1; y1 = y }
        val gradient = if (x1 == x0) 1.0 else (y1 - y0).toDouble() / (x1 - x0)
        var cross = y0.toDouble()
        for (x in x0..x1) {
            val y = cross.toInt()
            val keep = (255 * (cross - y)).toInt()
            if (steep) {
                s.blendPixelColorXY(y, x, color, 255 - keep)
                s.blendPixelColorXY(y + 1, x, color, keep)
            } else {
                s.blendPixelColorXY(x, y, color, 255 - keep)
                s.blendPixelColorXY(x, y + 1, color, keep)
            }
            cross += gradient
        }
    }
}
