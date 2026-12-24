package com.magicghar.crm

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.util.Base64
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors

class KycPdfModule(context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  private val worker = Executors.newSingleThreadExecutor()
  override fun getName() = "KycPdfPreview"
  @ReactMethod fun render(uri: String, index: Int, promise: Promise) {
    worker.execute {
      try {
        val file = File(Uri.parse(uri).path ?: "").canonicalFile
        val cache = reactApplicationContext.cacheDir.canonicalFile
        require(file.path.startsWith(cache.path + File.separator)) { "Only private cached files can be previewed" }
        ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY).use { descriptor ->
          PdfRenderer(descriptor).use { renderer ->
            require(index >= 0 && index < renderer.pageCount) { "Invalid PDF page" }
            renderer.openPage(index).use { page ->
              val scale = minOf(2.0, 1400.0 / maxOf(page.width, page.height))
              val bitmap = Bitmap.createBitmap(maxOf(1, (page.width * scale).toInt()), maxOf(1, (page.height * scale).toInt()), Bitmap.Config.ARGB_8888)
              try {
                bitmap.eraseColor(Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                val bytes = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.PNG, 100, bytes)
                val result = Arguments.createMap()
                result.putInt("pages", renderer.pageCount)
                result.putString("uri", "data:image/png;base64," + Base64.encodeToString(bytes.toByteArray(), Base64.NO_WRAP))
                promise.resolve(result)
              } finally { bitmap.recycle() }
            }
          }
        }
      } catch (e: Exception) { promise.reject("PDF_PREVIEW", "Cannot preview this PDF. It may be damaged or password protected.", e) }
    }
  }
  override fun invalidate() { worker.shutdown(); super.invalidate() }
}

class KycPdfPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(KycPdfModule(context))
  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
