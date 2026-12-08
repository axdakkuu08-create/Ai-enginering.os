package com.retro.aios

import android.app.Application
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.clerk.api.Clerk
import com.clerk.api.ui.ClerkColors
import com.clerk.api.ui.ClerkDesign
import com.clerk.api.ui.ClerkTheme

class RetroApplication : Application() {
    override fun onCreate() {
        super.onCreate()

        val publishableKey = BuildConfig.CLERK_PUBLISHABLE_KEY
        if (publishableKey.isBlank()) return

        val retroClerkTheme = ClerkTheme(
            colors = ClerkColors(
                primary = Color(0xFF9B7BFF),
                background = Color(0xFF151521),
                input = Color(0xFF20202D),
                foreground = Color(0xFFF5F3FF),
                mutedForeground = Color(0xFFB4B0C7),
                primaryForeground = Color(0xFF100D1C),
                inputForeground = Color(0xFFF5F3FF),
                ring = Color(0xFF9B7BFF),
                muted = Color(0xFF272638),
                border = Color(0xFF38364B),
            ),
            design = ClerkDesign(borderRadius = 16.dp),
        )

        try {
            Clerk.initialize(
                context = this,
                publishableKey = publishableKey,
                theme = retroClerkTheme,
            )
            initializationError = null
        } catch (error: Exception) {
            // Keep startup alive so the UI can report a recoverable setup error.
            initializationError = error.message?.takeIf { it.isNotBlank() }
                ?: error::class.java.simpleName
        }
    }

    companion object {
        @Volatile
        var initializationError: String? = null
            private set
    }
}
