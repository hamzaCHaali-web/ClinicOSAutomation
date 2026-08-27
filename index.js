const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require("@whiskeysockets/baileys");

const P = require("pino");
const qrcode = require("qrcode-terminal");

const aiClient = require("./ai-client");


// ============================================================
// CONFIG
// ============================================================

const AUTH_DIR = "./auth";


// ============================================================
// START WHATSAPP
// ============================================================

async function startWhatsApp() {

  console.log("\n========================================");
  console.log("       ClinicOS WhatsApp Bot");
  console.log("========================================\n");


  // ==========================================================
  // AUTH
  // ==========================================================

  const {
    state,
    saveCreds
  } = await useMultiFileAuthState(AUTH_DIR);


  // ==========================================================
  // SOCKET
  // ==========================================================

  const sock = makeWASocket({

    auth: state,

    logger: P({
      level: "silent"
    }),

    printQRInTerminal: false
  });


  // ==========================================================
  // CONNECTION
  // ==========================================================

  sock.ev.on(
    "connection.update",
    async (update) => {

      const {
        connection,
        lastDisconnect,
        qr
      } = update;


      // ======================================================
      // QR
      // ======================================================

      if (qr) {

        console.log(
          "\n========== SCAN QR ==========\n"
        );

        qrcode.generate(
          qr,
          {
            small: true
          }
        );

        console.log(
          "\n=============================\n"
        );
      }


      // ======================================================
      // CONNECTED
      // ======================================================

      if (connection === "open") {

        console.log(
          "\n✓ WhatsApp connected\n"
        );

      }


      // ======================================================
      // DISCONNECTED
      // ======================================================

      if (connection === "close") {

        const statusCode =
          lastDisconnect
            ?.error
            ?.output
            ?.statusCode;


        console.log(
          "\n========== WHATSAPP DISCONNECTED =========="
        );

        console.log(
          "Status:",
          statusCode
        );


        // ====================================================
        // LOGGED OUT
        // ====================================================

        if (
          statusCode ===
          DisconnectReason.loggedOut
        ) {

          console.log(
            "\n❌ WhatsApp logged out."
          );

          console.log(
            `Delete ${AUTH_DIR} and restart the bot.\n`
          );

          return;
        }


        // ====================================================
        // RECONNECT
        // ====================================================

        console.log(
          "🔄 Reconnecting...\n"
        );


        // Small delay to avoid rapid reconnect loops
        setTimeout(
          () => {
            startWhatsApp().catch(
              console.error
            );
          },
          3000
        );
      }

    }
  );


  // ==========================================================
  // SAVE CREDENTIALS
  // ==========================================================

  sock.ev.on(
    "creds.update",
    saveCreds
  );


  // ==========================================================
  // RECEIVE MESSAGES
  // ==========================================================

  sock.ev.on(
    "messages.upsert",
    async ({
      messages,
      type
    }) => {

      console.log(
        "\n========== MESSAGES UPSERT =========="
      );

      console.log(
        "Type:",
        type
      );

      console.log(
        "Total:",
        messages.length
      );


      // ======================================================
      // PROCESS EVERY MESSAGE
      // ======================================================

      for (
        const msg of messages
      ) {

        try {

          // ==================================================
          // CHECK MESSAGE
          // ==================================================

          if (!msg) {

            console.log(
              "⏭ Skipped: empty message"
            );

            continue;
          }


          if (!msg.message) {

            console.log(
              "⏭ Skipped: no message content"
            );

            continue;
          }


          // ==================================================
          // IGNORE BOT'S OWN MESSAGE
          // ==================================================

          if (
            msg.key?.fromMe
          ) {

            console.log(
              "⏭ Skipped: fromMe"
            );

            continue;
          }


          // ==================================================
          // CHAT ID
          // ==================================================

          const chatId =
            msg.key?.remoteJid;


          if (!chatId) {

            console.log(
              "⏭ Skipped: no remoteJid"
            );

            continue;
          }


          // ==================================================
          // EXTRACT TEXT
          // ==================================================

          const text =
            msg.message?.conversation ||

            msg.message
              ?.extendedTextMessage
              ?.text ||

            msg.message
              ?.imageMessage
              ?.caption ||

            msg.message
              ?.videoMessage
              ?.caption;


          if (!text) {

            console.log(
              "⏭ Skipped: message has no text"
            );

            continue;
          }


          // ==================================================
          // MESSAGE LOG
          // ==================================================

          console.log(
            "\n========== MESSAGE =========="
          );

          console.log(
            "Chat ID:",
            chatId
          );

          console.log(
            "Message:",
            text
          );


          // ==================================================
          // SEND TO AI CLIENT
          // ==================================================

          console.log(
            "\n🤖 Sending to AI Client..."
          );


          const result =
            await aiClient.chat({

              chatId: chatId,

              message: text

            });


          // ==================================================
          // AI RESULT
          // ==================================================

          console.log(
            "\n========== AI RESULT =========="
          );

          console.log(
            result
          );


          if (!result) {

            throw new Error(
              "AI Client returned empty result"
            );
          }


          // ==================================================
          // GET REPLY
          // ==================================================

          let reply;


          if (
            typeof result ===
            "string"
          ) {

            reply = result;

          } else {

            reply =
              result.reply;
          }


          if (
            !reply ||
            typeof reply !== "string"
          ) {

            throw new Error(
              "AI Client returned no valid reply"
            );
          }


          // ==================================================
          // SEND WHATSAPP MESSAGE
          // ==================================================

          console.log(
            "\n📤 Sending reply..."
          );


          await sock.sendMessage(
            chatId,
            {
              text: reply
            }
          );


          // ==================================================
          // SUCCESS
          // ==================================================

          console.log(
            "\n✓ Reply sent"
          );

          console.log(
            "Chat ID:",
            chatId
          );

        } catch (error) {

          // ==================================================
          // MESSAGE ERROR
          // ==================================================

          console.error(
            "\n========== MESSAGE ERROR =========="
          );

          console.error(
            error
          );


          // ==================================================
          // TRY ERROR REPLY
          // ==================================================

          try {

            const errorChatId =
              msg.key?.remoteJid;


            if (
              errorChatId &&
              !msg.key?.fromMe
            ) {

              await sock.sendMessage(
                errorChatId,
                {
                  text:
                    "سمح ليا، وقع مشكل مؤقت. عاود حاول من بعد."
                }
              );

            }

          } catch (sendError) {

            console.error(
              "\n❌ Failed to send error message:"
            );

            console.error(
              sendError
            );
          }
        }
      }

    }
  );


  // ==========================================================
  // OPTIONAL: MESSAGE RECEIPTS / OTHER EVENTS
  // ==========================================================

  sock.ev.on(
    "messages.update",
    () => {
      // Intentionally ignored
    }
  );


  console.log(
    "✓ WhatsApp event handlers ready"
  );
}


// ============================================================
// START
// ============================================================

startWhatsApp()
  .catch(
    (error) => {

      console.error(
        "\n========== FATAL ERROR =========="
      );

      console.error(
        error
      );

      process.exit(1);
    }
  );