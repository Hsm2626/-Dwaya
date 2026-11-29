package expo.modules.dwayasms

import android.content.Context
import android.os.Build
import android.telephony.SmsManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Dwaya's own native module: sends an SMS through the phone's SIM card, without opening the SMS app.
 * JavaScript asks for the SEND_SMS permission first (src/lib/sms.ts); without it Android throws a
 * SecurityException, which rejects the promise.
 */
class DwayaSmsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("DwayaSms")

    AsyncFunction("sendAsync") { phone: String, message: String ->
      val sms: SmsManager = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        context.getSystemService(SmsManager::class.java)
      } else {
        @Suppress("DEPRECATION")
        SmsManager.getDefault()
      }
      // Arabic text uses 70 characters per SMS part, so longer messages are split and re-joined by the phone.
      val parts = sms.divideMessage(message)
      if (parts.size > 1) {
        sms.sendMultipartTextMessage(phone, null, parts, null, null)
      } else {
        sms.sendTextMessage(phone, null, message, null, null)
      }
      true
    }
  }
}
