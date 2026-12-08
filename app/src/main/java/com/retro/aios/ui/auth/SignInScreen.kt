package com.retro.aios.ui.auth

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.graphics.Color
import com.clerk.api.ui.ClerkColors
import com.clerk.api.ui.ClerkTheme
import com.clerk.ui.auth.AuthView

@Composable
fun SignInScreen() {
    val clerkTheme = ClerkTheme(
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
    )

    // Clerk owns the authentication view's internal scrolling and measurement.
    // Do not place AuthView inside a second vertically-scrolling Compose parent.
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(horizontal = 12.dp, vertical = 8.dp),
    ) {
        AuthView(clerkTheme = clerkTheme)
    }
}
