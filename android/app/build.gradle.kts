import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Chave de assinatura fixa: todo APK sai com a mesma assinatura, então
// instalar uma versão nova por cima da antiga funciona sem desinstalar.
val keyProps = Properties().apply {
    val f = rootProject.file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

android {
    namespace = "br.qgdocla.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "br.qgdocla.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 6
        versionName = "1.5"
        // Endereço do site carregado pelo app
        buildConfigField("String", "SITE_URL", "\"https://qg-do-cla.vercel.app/\"")
    }

    signingConfigs {
        create("qg") {
            storeFile = file("qg-do-cla.jks")
            storePassword = keyProps.getProperty("QG_STORE_PASSWORD")
            keyAlias = keyProps.getProperty("QG_KEY_ALIAS")
            keyPassword = keyProps.getProperty("QG_KEY_PASSWORD")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("qg")
        }
        debug {
            signingConfig = signingConfigs.getByName("qg")
        }
    }

    buildFeatures { buildConfig = true }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.work:work-runtime-ktx:2.9.1")
}
