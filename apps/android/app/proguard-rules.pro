# AdScreen v1.3.0 ProGuard/R8 rules

# Keep Retrofit/Gson/Kotlin serialization models and fields
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class com.adscreen.player.data.model.** { *; }
-keepclassmembers class com.adscreen.player.data.model.** { *; }
-keep @kotlinx.serialization.Serializable class * { *; }
-keepclassmembers class **$$serializer { *; }
-keepclassmembers class ** {
    @kotlinx.serialization.SerialName <fields>;
}

# Keep Android components referenced from manifest/reflection
-keep class com.adscreen.player.receivers.KioskDeviceAdminReceiver { *; }
-keep class com.adscreen.player.receivers.BootReceiver { *; }
-keep class com.adscreen.player.receivers.InstallResultReceiver { *; }
-keep class com.adscreen.player.receivers.PackageReplacedReceiver { *; }
-keep class com.adscreen.player.core.update.UpdateWorker { *; }

# OkHttp/Coroutines/Media3 basic keeps
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
-dontwarn com.google.api.client.**
-dontwarn org.joda.time.**
-keep class okhttp3.** { *; }
-keep interface okhttp3.** { *; }
-keep class androidx.work.** { *; }
-keep class androidx.media3.** { *; }
-keep class com.google.crypto.tink.** { *; }
-keep class androidx.security.crypto.** { *; }
