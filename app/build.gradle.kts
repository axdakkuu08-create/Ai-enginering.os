plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val clerkPublishableKey = providers.gradleProperty("CLERK_PUBLISHABLE_KEY")
    .orElse(providers.environmentVariable("CLERK_PUBLISHABLE_KEY"))
    .orElse("pk_test_ZGl2ZXJzZS1yYW0tODY5OC5jbGVyay5hY2NvdW50cy5kZXYk")
val aiosApiBaseUrl = providers.gradleProperty("AIOS_API_BASE_URL")
    .orElse(providers.environmentVariable("AIOS_API_BASE_URL"))
    .orElse("https://aios-api-staging.onrender.com")

android {
    namespace = "com.retro.aios"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.retro.aios"
        minSdk = 24
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"

        buildConfigField("String", "CLERK_PUBLISHABLE_KEY", "\"" + clerkPublishableKey.get() + "\"")
        buildConfigField("String", "AIOS_API_BASE_URL", "\"" + aiosApiBaseUrl.get() + "\"")
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    buildTypes {
        getByName("release") {
            val releaseKey = providers.gradleProperty("CLERK_PUBLISHABLE_KEY")
                .orElse(providers.environmentVariable("CLERK_PUBLISHABLE_KEY"))
                .orElse("")
            buildConfigField("String", "CLERK_PUBLISHABLE_KEY", "\"" + releaseKey.get() + "\"")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

tasks.configureEach {
    if (name.contains("Release", ignoreCase = true)) {
        doFirst {
            val releaseKey = providers.gradleProperty("CLERK_PUBLISHABLE_KEY")
                .orElse(providers.environmentVariable("CLERK_PUBLISHABLE_KEY"))
                .orElse("")
                .get()
            val releaseApi = providers.gradleProperty("AIOS_API_BASE_URL")
                .orElse(providers.environmentVariable("AIOS_API_BASE_URL"))
                .orElse("")
                .get()
            if (!releaseKey.startsWith("pk_live_")) {
                throw GradleException("Release builds require an explicitly configured production Clerk publishable key.")
            }
            if (!releaseApi.startsWith("https://") || releaseApi.contains("staging", ignoreCase = true)) {
                throw GradleException("Release builds require an explicit non-staging HTTPS AIOS API URL.")
            }
        }
    }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.06.01"))
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3:1.4.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.0")
    implementation("com.clerk:clerk-android-ui:1.4.1")
    debugImplementation("androidx.compose.ui:ui-tooling")
}

// CI verification: Android SDK setup retry.

// CI verification: retry with supported Android SDK package selection.
