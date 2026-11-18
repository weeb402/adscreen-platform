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

    // Release signing material lives outside Git in apps/android/keystore/.
    // CI can supply the same values via ADSCREEN_KEYSTORE_* environment
    // variables or -Padscreen.keystore* Gradle properties.
    val releaseKeystoreProperties = Properties().apply {
        val propertiesFile = rootProject.file("keystore/keystore.properties")
        if (propertiesFile.exists()) {
            propertiesFile.inputStream().use { load(it) }
        }
    }
    fun signingValue(
        propertyName: String,
        envName: String,
        gradleName: String
    ): String? {
        return releaseKeystoreProperties.getProperty(propertyName)?.takeIf { it.isNotBlank() }
            ?: System.getenv(envName)?.takeIf { it.isNotBlank() }
            ?: (project.findProperty(gradleName) as String?)?.takeIf { it.isNotBlank() }
    }

    val releaseStoreFile = signingValue(
        "storeFile",
        "ADSCREEN_KEYSTORE_FILE",
        "adscreen.keystoreFile"
    )
    val releaseStorePassword = signingValue(
        "storePassword",
        "ADSCREEN_KEYSTORE_PASSWORD",
        "adscreen.keystorePassword"
    )
    val releaseKeyAlias = signingValue(
        "keyAlias",
        "ADSCREEN_KEY_ALIAS",
        "adscreen.keyAlias"
    )
    val releaseKeyPassword = signingValue(
        "keyPassword",
        "ADSCREEN_KEY_PASSWORD",
        "adscreen.keyPassword"
    )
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

    if (releaseTaskRequested && !releaseSigningReady) {
        throw GradleException(
            "Release signing is not configured. Add apps/android/keystore/keystore.properties " +
                "or set ADSCREEN_KEYSTORE_FILE, ADSCREEN_KEYSTORE_PASSWORD, " +
                "ADSCREEN_KEY_ALIAS, and ADSCREEN_KEY_PASSWORD."
        )
    }

    defaultConfig {
        applicationId = "com.adscreen.player"
        minSdk = 24
        targetSdk = 35
        versionCode = 11
        versionName = "1.3.5"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        buildConfigField("String", "APP_NAME", "\"AdScreen Platform\"")
        val overridePin =
            (project.findProperty("adscreen.overridePin") as String?)
                ?: System.getenv("ADSCREEN_OVERRIDE_PIN")
                ?: "2580"
        buildConfigField("String", "SERVER_OVERRIDE_PIN", "\"$overridePin\"")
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
            // Sideload updates are only accepted when the signing key matches the
            // previously installed APK. CI builds therefore use the same
            // committed release keystore for debug artifacts. If the keystore is
            // missing locally, fall back to the default debug signing config.
            signingConfig =
                if (releaseSigningReady) {
                    signingConfigs.getByName("release")
                } else {
                    signingConfigs.getByName("debug")
                }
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

    testImplementation(libs.junit)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    debugImplementation(libs.androidx.ui.tooling)
}
