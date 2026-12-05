package com.retro.aios.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val RetroDarkColors = darkColorScheme(
    primary = Color(0xFFB39BFF),
    onPrimary = Color(0xFF160F2B),
    secondary = Color(0xFF75D8E8),
    background = Color(0xFF0B0B12),
    onBackground = Color(0xFFF5F3FF),
    surface = Color(0xFF151521),
    onSurface = Color(0xFFF5F3FF),
    surfaceVariant = Color(0xFF20202D),
    onSurfaceVariant = Color(0xFFB4B0C7),
    outline = Color(0xFF38364B),
)

@Composable
fun RetroTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = RetroDarkColors,
        typography = MaterialTheme.typography,
        content = content,
    )
}
