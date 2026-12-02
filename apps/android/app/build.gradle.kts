import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlinx.serialization)
}

android {
    namespace = "com.adscreen.player"
    compileSdk = 35

    // One persistent production key signs every APK (debug and release, local
    // and CI) so sideloaded upgrades never fail with a signature mismatch.
    // CI/CD can still override the checked-in material with the same secrets.
    val persistentKeystore = rootProject.file("keystore/adscreen-release.jks")
    val releaseKeystoreProperties = Properties().apply {
        val propertiesFile = rootProject.file("keystore/keystore.properties")
        if (propertiesFile.exists()) {
            propertiesFile.inputStream().use { load(it) }
        }
    }
    fun signingValue(propertyName: String, envName: String): String? =
        System.getenv(envName)?.takeIf { it.isNotBlank() }
            ?: releaseKeystoreProperties.getProperty(propertyName)?.takeIf { it.isNotBlank() }

    val releaseStoreFile =
        signingValue("storeFile", "ADSCREEN_KEYSTORE_FILE")
            ?: "keystore/adscreen-release.jks".takeIf { persistentKeystore.exists() }
    val releaseStorePassword = signingValue("storePassword", "ADSCREEN_KEYSTORE_PASSWORD")
    val releaseKeyAlias = signingValue("keyAlias", "ADSCREEN_KEY_ALIAS")
    val releaseKeyPassword = signingValue("keyPassword", "ADSCREEN_KEY_PASSWORD")
    val releaseKeystore = releaseStoreFile?.let { rootProject.file(it) }
    val releaseSigningReady =
        releaseStoreFile != null &&
            releaseStorePassword != null &&
            releaseKeyAlias != null &&
            releaseKeyPassword != null &&
            releaseKeystore?.exists() == true
    val releaseTaskRequested = gradle.startParameter.taskNames.any { requestedTask ->
        val taskName = requestedTask.substringAfterLast(':').lowercase()
        taskName.contains("release") ||
            taskName == "build" ||
            taskName == "assemble" ||
            taskName == "bundle"
    }

    signingConfigs {
        create("release") {
            if (releaseSigningReady && releaseKeystore != null) {
                storeFile = releaseKeystore
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    if (!releaseSigningReady) {
        throw GradleException(
            "Persistent signing key is missing. Expected " +
                "keystore/adscreen-release.jks with keystore/keystore.properties, " +
                "or ADSCREEN_KEYSTORE_FILE, ADSCREEN_KEYSTORE_PASSWORD, " +
                "ADSCREEN_KEY_ALIAS, and ADSCREEN_KEY_PASSWORD from CI/CD secrets."
        )
    }

    defaultConfig {
        applicationId = "com.adscreen.player"
        // Android 7.0 (API 24) is the oldest supported signage OS.
        minSdk = 24
        targetSdk = 35
        versionCode = 16
        versionName = "1.6.2"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        buildConfigField("String", "APP_NAME", "\"AdScreen Platform\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            isDebuggable = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
            // Override with -Padscreen.serverUrl=https://your-domain or the
            // ADSCREEN_SERVER_URL environment variable at build time. Release
            // builds must never point at a developer machine.
            val configuredReleaseUrl =
                (project.findProperty("adscreen.serverUrl") as String?)
                    ?: System.getenv("ADSCREEN_SERVER_URL")
            if (configuredReleaseUrl.isNullOrBlank() && releaseTaskRequested) {
                throw GradleException(
                    "Release builds require ADSCREEN_SERVER_URL or -Padscreen.serverUrl=https://your-domain"
                )
            }
            val releaseServerUrl =
                (configuredReleaseUrl ?: "https://app.adscreen.app")
                    .trim()
                    .trimEnd('/')
            val forbiddenHosts = listOf(
                "localhost",
                "127.0.0.1",
                "0.0.0.0",
                "10.0.2.2",
                "[::1]"
            )
            if (forbiddenHosts.any { releaseServerUrl.contains(it, ignoreCase = true) }) {
                throw GradleException(
                    "ADSCREEN_SERVER_URL must not point to a localhost/emulator host in release builds: $releaseServerUrl"
                )
            }
            if (!releaseServerUrl.startsWith("https://")) {
                throw GradleException(
                    "ADSCREEN_SERVER_URL must use https:// in release builds: $releaseServerUrl"
                )
            }
            buildConfigField("String", "DEFAULT_SERVER_URL", "\"$releaseServerUrl\"")
        }
        debug {
            applicationIdSuffix = ".debug"
            isDebuggable = true
            // QA/sideload builds must carry the same signature as production,
            // otherwise replacing an existing install fails with
            // "App not installed" because of a certificate mismatch.
            signingConfig = signingConfigs.getByName("release")
            // Public sideload builds point at the hosted production backend by
            // default so a freshly installed APK can pair immediately. Local
            // emulator development can override this with
            // -Padscreen.serverUrl=http://10.0.2.2:3000 or ADSCREEN_SERVER_URL.
            val debugServerUrl =
                (project.findProperty("adscreen.serverUrl") as String?)
                    ?: System.getenv("ADSCREEN_SERVER_URL")
                    ?: "https://adscreen-web.vercel.app"
            buildConfigField(
                "String",
                "DEFAULT_SERVER_URL",
                "\"${debugServerUrl.trim().trimEnd('/')}\""
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
        isCoreLibraryDesugaringEnabled = true
    }

    kotlinOptions {
        jvmTarget = "21"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.0.4")

    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)

    // Media3 ExoPlayer
    implementation(libs.media3.exoplayer)
    implementation(libs.media3.datasource)
    implementation(libs.media3.ui)

    // Coil Image Loader
    implementation(libs.coil.compose)

    // Networking, JSON Serialization, Coroutines
    implementation(libs.okhttp)
    implementation(libs.okhttp.logging)
    implementation(libs.kotlinx.coroutines)
    implementation(libs.kotlinx.serialization.json)

    // WorkManager
    implementation(libs.androidx.work)

    // Security
    implementation(libs.androidx.security.crypto)

    // USB / SAF folder selection
    implementation("androidx.documentfile:documentfile:1.0.1")

    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    debugImplementation(libs.androidx.ui.tooling)
}
