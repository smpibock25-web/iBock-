plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val serverUrlProp: String = (project.findProperty("ibock.serverUrl") as String?)
    ?.trim()
    ?.removeSuffix("/")
    ?: "https://ais-pre-dsavy7yewxapd5wg2cdcko-1040975126146.europe-west2.run.app"

android {
    namespace = "ai.ibock.mouselava"
    compileSdk = 34

    defaultConfig {
        applicationId = "ai.ibock.mouselava"
        minSdk = 26
        targetSdk = 34
        versionCode = 3
        versionName = "3.0.0"

        buildConfigField("String", "IBOCK_SERVER_URL", "\"$serverUrlProp\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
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

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.2")
    implementation("com.google.android.material:material:1.12.0")
}
