package com.adscreen.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PlaceholderTest {
    @Test
    fun testScaffoldSanity() {
        assertEquals("AdScreen Platform", BuildConfig.APP_NAME)
        assertTrue("Scaffold is active", true)
    }
}
