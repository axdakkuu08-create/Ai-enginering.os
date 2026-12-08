package com.retro.aios.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.clerk.api.Clerk
import com.retro.aios.BuildConfig
import com.retro.aios.RetroApplication
import com.retro.aios.data.AiosApiClient
import com.retro.aios.data.AiosApiException
import com.retro.aios.data.MeResponse
import com.retro.aios.ui.auth.SignInScreen
import com.retro.aios.ui.workspace.WorkspaceScreen
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch

@Composable
fun RetroApp() {
    if (BuildConfig.CLERK_PUBLISHABLE_KEY.isBlank()) {
        SetupRequiredScreen()
        return
    }

    RetroApplication.initializationError?.let { error ->
        InitializationErrorScreen()
        return
    }

    val initialized by Clerk.isInitialized.collectAsStateWithLifecycle(initialValue = false)
    val user by Clerk.userFlow.collectAsStateWithLifecycle(initialValue = null)
    var me by remember { mutableStateOf<MeResponse?>(null) }
    var loading by remember { mutableStateOf(false) }
    var apiError by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(initialized, user?.id) {
        me = null
        apiError = null
        if (initialized && user != null) {
            loading = true
            try {
                me = AiosApiClient().getMe()
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                apiError = when (error) {
                    is AiosApiException -> error.message
                    else -> "Could not connect to AIOS. Check your connection and try again."
                }
            } finally {
                loading = false
            }
        } else {
            loading = false
        }
    }

    when {
        !initialized -> LoadingScreen("Preparing secure sign-in…")
        user == null -> SignInScreen()
        loading -> LoadingScreen("Connecting to your AIOS workspace…")
        apiError != null -> WorkspaceConnectionError(
            message = apiError.orEmpty(),
            onRetry = {
                scope.launch {
                    loading = true
                    apiError = null
                    try {
                        me = AiosApiClient().getMe()
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (error: Exception) {
                        apiError = when (error) {
                            is AiosApiException -> error.message
                            else -> "Could not connect to AIOS."
                        }
                    } finally {
                        loading = false
                    }
                }
            },
            onSignOut = {
                scope.launch { Clerk.auth.signOut() }
            },
        )
        me != null -> WorkspaceScreen(
            identity = me!!,
            onSignOut = {
                scope.launch {
                    me = null
                    Clerk.auth.signOut()
                }
            },
        )
        else -> LoadingScreen("Loading workspace…")
    }
}

@Composable
private fun LoadingScreen(message: String) {
    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            CircularProgressIndicator(color = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.height(16.dp))
            Text(message, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable
private fun InitializationErrorScreen() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Secure sign-in could not start", style = MaterialTheme.typography.headlineSmall)
            Text(
                "Clerk initialization failed. Check the app configuration and try again.",
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun SetupRequiredScreen() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Text(
            text = "Clerk development publishable key is not configured.",
            modifier = Modifier.padding(24.dp),
        )
    }
}

@Composable
private fun WorkspaceConnectionError(
    message: String,
    onRetry: () -> Unit,
    onSignOut: () -> Unit,
) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Workspace unavailable", style = MaterialTheme.typography.headlineSmall)
            Text(message, style = MaterialTheme.typography.bodyMedium)
            Button(onClick = onRetry) { Text("Retry") }
            OutlinedButton(onClick = onSignOut) { Text("Sign out") }
        }
    }
}
