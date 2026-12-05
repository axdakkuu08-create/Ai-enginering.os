package com.retro.aios.data

import com.clerk.api.Clerk
import com.retro.aios.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

data class MeResponse(
    val subject: String,
    val permissions: List<String>,
)

class AiosApiException(
    val statusCode: Int,
    message: String,
) : Exception(message)

class AiosApiClient(
    private val baseUrl: String = BuildConfig.AIOS_API_BASE_URL,
) {
    suspend fun getMe(): MeResponse {
        val token = Clerk.auth.getToken()
            ?: throw AiosApiException(401, "Your session needs to be refreshed. Please sign in again.")

        return withContext(Dispatchers.IO) {
            val base = baseUrl.trimEnd('/')
            require(base.startsWith("https://")) { "AIOS API must use HTTPS." }

            val connection = (URL("$base/v1/me").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 15_000
                useCaches = false
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("X-AIOS-Client", "android-native")
            }

            try {
                val status = connection.responseCode
                val stream = if (status in 200..299) connection.inputStream else connection.errorStream
                val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()

                if (status !in 200..299) {
                    val safeMessage = when (status) {
                        401 -> "Your session could not be verified. Please sign in again."
                        403 -> "This account is not allowed to access this resource."
                        429 -> "Too many requests. Please wait and try again."
                        503 -> "The AIOS service is temporarily unavailable."
                        else -> "AIOS could not load your workspace (HTTP $status)."
                    }
                    throw AiosApiException(status, safeMessage)
                }

                val json = JSONObject(body)
                val permissionsJson = json.optJSONArray("permissions")
                val permissions = buildList {
                    if (permissionsJson != null) {
                        for (index in 0 until permissionsJson.length()) {
                            val permission = permissionsJson.optString(index)
                            if (permission.isNotBlank()) add(permission)
                        }
                    }
                }
                val subject = json.optString("subject")
                if (subject.isBlank()) throw AiosApiException(status, "AIOS returned an invalid identity response.")

                MeResponse(subject = subject, permissions = permissions)
            } finally {
                connection.disconnect()
            }
        }
    }
}
