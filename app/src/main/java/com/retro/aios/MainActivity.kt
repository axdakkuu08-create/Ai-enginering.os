package com.retro.aios

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.lifecycle.lifecycleScope
import com.clerk.api.Clerk
import com.retro.aios.ui.RetroApp
import com.retro.aios.ui.theme.RetroTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleClerkCallback(intent)
        setContent {
            RetroTheme {
                RetroApp()
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleClerkCallback(intent)
    }

    private fun handleClerkCallback(intent: Intent?) {
        val uri = intent?.data ?: return
        lifecycleScope.launch {
            Clerk.auth.handle(uri)
        }
    }
}
