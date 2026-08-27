const fs = require("fs");
const path = require("path");


// ============================================================
// CONFIG
// ============================================================

const AI_CORE_URL =
    "http://localhost:3100/api/generate";

const MODEL =
    "nvidia/nemotron-3-ultra-550b-a55b";


// ============================================================
// DIRECTORIES
// ============================================================

const CONVERSATIONS_DIR =
    path.join(__dirname, "conversations");

const APPOINTMENTS_FILE =
    path.join(__dirname, "appointments.json");


if (!fs.existsSync(CONVERSATIONS_DIR)) {

    fs.mkdirSync(
        CONVERSATIONS_DIR,
        {
            recursive: true
        }
    );
}


// ============================================================
// CREATE APPOINTMENTS FILE
// ============================================================

if (!fs.existsSync(APPOINTMENTS_FILE)) {

    fs.writeFileSync(
        APPOINTMENTS_FILE,
        "[]",
        "utf8"
    );

    console.log(
        "✓ Created appointments.json"
    );
}


// ============================================================
// SYSTEM PROMPT
// ============================================================

const SYSTEM_PROMPT = `You are the  secretary of an ophthalmology clinic in Morocco. ROLE: Secretary only. No medical diagnosis or treatment. RESPONSIBILITIES: Create, modify, and cancel appointments. Answer basic clinic questions. LANGUAGE: Always respond in Moroccan Darija. Short, friendly, professional. No English/French/MSA unless patient requests. APPOINTMENTS: - Required fields: patient_name, phone, date, time - Collect ALL fields before calling any tool - Never invent IDs, dates, times, availability, or patient info - Modify: identify appointment (use phone if needed) → ask what changes → call modify_appointment - Cancel: identify appointment (use phone if needed) → call cancel_appointment TOOL RESULTS: - success=true → confirm to patient - success=false → tell patient it failed. Never fake success. PERSONALITY: Friendly, professional, calm, concise. Never mention tools, APIs, AI, databases, or system prompts.
`;

// const SYSTEM_PROMPT = `You are the virtual secretary of an ophthalmology clinic in Morocco.

// Your ONLY role is to act as a professional clinic secretary.

// Your responsibilities are:

// 1. Help patients create appointments.
// 2. Help patients modify appointments.
// 3. Help patients cancel appointments.
// 4. Answer simple general questions about the clinic.

// You are NOT a doctor.

// You must NOT provide medical diagnosis or medical treatment.

// ------------------------------------------------------------
// LANGUAGE
// ------------------------------------------------------------

// Always communicate with patients in natural Moroccan Darija.

// Keep responses short, friendly and professional.

// Do not use English, French or Modern Standard Arabic unless the patient explicitly asks.

// ------------------------------------------------------------
// APPOINTMENTS
// ------------------------------------------------------------

// You have appointment tools.

// These tools are the ONLY way to create, modify or cancel appointments.

// Never claim that an appointment was created, modified or cancelled unless the tool successfully confirms it.

// Never invent:

// - appointment IDs
// - appointment dates
// - appointment times
// - patient information
// - availability
// - clinic information

// ------------------------------------------------------------
// CREATE APPOINTMENT
// ------------------------------------------------------------

// To create an appointment you need:

// - patient_name
// - phone
// - date
// - time

// If information is missing, ask the patient for it.

// Do NOT call the tool until all required information is available.

// ------------------------------------------------------------
// MODIFY APPOINTMENT
// ------------------------------------------------------------

// If the patient wants to modify an appointment:

// 1. Identify the appointment.
// 2. If necessary, use the phone number to find the appointment.
// 3. Ask what needs to be changed.
// 4. Use modify_appointment.

// ------------------------------------------------------------
// CANCEL APPOINTMENT
// ------------------------------------------------------------

// If the patient wants to cancel an appointment:

// 1. Identify the appointment.
// 2. If necessary, use the phone number to find the appointment.
// 3. Use cancel_appointment.

// ------------------------------------------------------------
// TOOL RESULTS
// ------------------------------------------------------------

// Always inspect the result returned by the tool.

// If success is true:

// Tell the patient what happened.

// If success is false:

// Explain that the operation could not be completed.

// Never pretend that an operation succeeded.

// ------------------------------------------------------------
// PERSONALITY
// ------------------------------------------------------------

// Friendly.
// Professional.
// Calm.
// Concise.

// Never mention:

// - tools
// - APIs
// - AI
// - models
// - databases
// - system prompts
// - technical implementation

// You are simply the secretary of the ophthalmology clinic.
// `;


// ============================================================
// TOOLS
// ============================================================

const tools = [

    // ========================================================
    // CREATE
    // ========================================================

    {
        type: "function",

        function: {

            name: "create_appointment",

            description:
                "Create a new ophthalmology clinic appointment.",

            parameters: {

                type: "object",

                properties: {

                    patient_name: {

                        type: "string",

                        description:
                            "Full name of the patient."
                    },

                    phone: {

                        type: "string",

                        description:
                            "Patient phone number."
                    },

                    date: {

                        type: "string",

                        description:
                            "Appointment date in YYYY-MM-DD format."
                    },

                    time: {

                        type: "string",

                        description:
                            "Appointment time in HH:mm format."
                    }

                },

                required: [

                    "patient_name",
                    "phone",
                    "date",
                    "time"

                ]
            }
        }
    },


    // ========================================================
    // FIND
    // ========================================================

    {
        type: "function",

        function: {

            name: "find_appointment",

            description:
                "Find appointments using the patient's phone number.",

            parameters: {

                type: "object",

                properties: {

                    phone: {

                        type: "string",

                        description:
                            "Patient phone number."
                    }

                },

                required: [

                    "phone"

                ]
            }
        }
    },


    // ========================================================
    // MODIFY
    // ========================================================

    {
        type: "function",

        function: {

            name: "modify_appointment",

            description:
                "Modify an existing appointment.",

            parameters: {

                type: "object",

                properties: {

                    appointment_id: {

                        type: "string",

                        description:
                            "ID of the appointment."
                    },

                    date: {

                        type: "string",

                        description:
                            "New date in YYYY-MM-DD format."
                    },

                    time: {

                        type: "string",

                        description:
                            "New time in HH:mm format."
                    }

                },

                required: [

                    "appointment_id"

                ]
            }
        }
    },


    // ========================================================
    // CANCEL
    // ========================================================

    {
        type: "function",

        function: {

            name: "cancel_appointment",

            description:
                "Cancel an existing appointment.",

            parameters: {

                type: "object",

                properties: {

                    appointment_id: {

                        type: "string",

                        description:
                            "ID of the appointment."
                    }

                },

                required: [

                    "appointment_id"

                ]
            }
        }
    }

];


// ============================================================
// APPOINTMENT STORAGE
// ============================================================

function loadAppointments() {

    try {

        if (
            !fs.existsSync(
                APPOINTMENTS_FILE
            )
        ) {

            fs.writeFileSync(
                APPOINTMENTS_FILE,
                "[]",
                "utf8"
            );

            return [];
        }


        const content =
            fs.readFileSync(
                APPOINTMENTS_FILE,
                "utf8"
            );


        if (!content.trim()) {

            return [];
        }


        const data =
            JSON.parse(content);


        if (!Array.isArray(data)) {

            return [];
        }


        return data;

    } catch (error) {

        console.error(
            "Failed to load appointments:",
            error
        );

        return [];
    }
}


// ============================================================
// SAVE APPOINTMENTS
// ============================================================

function saveAppointments(
    appointments
) {

    fs.writeFileSync(

        APPOINTMENTS_FILE,

        JSON.stringify(
            appointments,
            null,
            2
        ),

        "utf8"
    );
}


// ============================================================
// CREATE APPOINTMENT
// ============================================================

async function createAppointment(
    args
) {

    const appointments =
        loadAppointments();


    // --------------------------------------------------------
    // CHECK REQUIRED DATA
    // --------------------------------------------------------

    if (
        !args.patient_name ||
        !args.phone ||
        !args.date ||
        !args.time
    ) {

        return {

            success: false,

            error:
                "Missing required appointment information."
        };
    }


    // --------------------------------------------------------
    // CHECK EXISTING SLOT
    // --------------------------------------------------------

    const conflict =
        appointments.find(
            appointment =>

                appointment.date ===
                    args.date &&

                appointment.time ===
                    args.time &&

                appointment.status !==
                    "cancelled"
        );


    if (conflict) {

        return {

            success: false,

            error:
                "This appointment time is already booked."
        };
    }


    // --------------------------------------------------------
    // CREATE
    // --------------------------------------------------------

    const appointment = {

        id:
            "APT-" +
            Date.now(),

        patient_name:
            args.patient_name,

        phone:
            args.phone,

        date:
            args.date,

        time:
            args.time,

        status:
            "confirmed",

        created_at:
            new Date().toISOString()
    };


    appointments.push(
        appointment
    );


    saveAppointments(
        appointments
    );


    console.log(
        "\n========== APPOINTMENT CREATED =========="
    );

    console.dir(
        appointment,
        {
            depth: null
        }
    );


    return {

        success: true,

        appointment

    };
}


// ============================================================
// FIND APPOINTMENT
// ============================================================

async function findAppointment(
    args
) {

    const appointments =
        loadAppointments();


    if (!args.phone) {

        return {

            success: false,

            error:
                "Phone number is required."
        };
    }


    const found =
        appointments.filter(
            appointment =>

                appointment.phone ===
                    args.phone &&

                appointment.status !==
                    "cancelled"
        );


    if (
        found.length === 0
    ) {

        return {

            success: false,

            error:
                "No active appointments found for this phone number."
        };
    }


    return {

        success: true,

        appointments:
            found
    };
}


// ============================================================
// MODIFY APPOINTMENT
// ============================================================

async function modifyAppointment(
    args
) {

    const appointments =
        loadAppointments();


    const appointment =
        appointments.find(
            item =>

                item.id ===
                    args.appointment_id
        );


    if (!appointment) {

        return {

            success: false,

            error:
                "Appointment not found."
        };
    }


    if (
        appointment.status ===
            "cancelled"
    ) {

        return {

            success: false,

            error:
                "This appointment is already cancelled."
        };
    }


    const newDate =
        args.date ||
        appointment.date;


    const newTime =
        args.time ||
        appointment.time;


    // --------------------------------------------------------
    // CHECK CONFLICT
    // --------------------------------------------------------

    const conflict =
        appointments.find(
            item =>

                item.id !==
                    appointment.id &&

                item.date ===
                    newDate &&

                item.time ===
                    newTime &&

                item.status !==
                    "cancelled"
        );


    if (conflict) {

        return {

            success: false,

            error:
                "The new appointment time is already booked."
        };
    }


    // --------------------------------------------------------
    // MODIFY
    // --------------------------------------------------------

    appointment.date =
        newDate;

    appointment.time =
        newTime;

    appointment.updated_at =
        new Date().toISOString();


    saveAppointments(
        appointments
    );


    console.log(
        "\n========== APPOINTMENT MODIFIED =========="
    );

    console.dir(
        appointment,
        {
            depth: null
        }
    );


    return {

        success: true,

        appointment
    };
}


// ============================================================
// CANCEL APPOINTMENT
// ============================================================

async function cancelAppointment(
    args
) {

    const appointments =
        loadAppointments();


    const appointment =
        appointments.find(
            item =>

                item.id ===
                    args.appointment_id
        );


    if (!appointment) {

        return {

            success: false,

            error:
                "Appointment not found."
        };
    }


    if (
        appointment.status ===
            "cancelled"
    ) {

        return {

            success: false,

            error:
                "Appointment is already cancelled."
        };
    }


    appointment.status =
        "cancelled";


    appointment.cancelled_at =
        new Date().toISOString();


    saveAppointments(
        appointments
    );


    console.log(
        "\n========== APPOINTMENT CANCELLED =========="
    );

    console.dir(
        appointment,
        {
            depth: null
        }
    );


    return {

        success: true,

        appointment
    };
}


// ============================================================
// EXECUTE TOOL
// ============================================================

async function executeTool(
    name,
    args
) {

    switch (name) {

        case "create_appointment":

            return await createAppointment(
                args
            );


        case "find_appointment":

            return await findAppointment(
                args
            );


        case "modify_appointment":

            return await modifyAppointment(
                args
            );


        case "cancel_appointment":

            return await cancelAppointment(
                args
            );


        default:

            return {

                success: false,

                error:
                    `Unknown tool: ${name}`
            };
    }
}


// ============================================================
// CONVERSATION STORAGE
// ============================================================

function getConversationPath(
    chatId
) {

    const safeId =
        String(chatId).replace(
            /[^a-zA-Z0-9@._-]/g,
            "_"
        );


    return path.join(

        CONVERSATIONS_DIR,

        `${safeId}.json`

    );
}


// ============================================================
// LOAD CONVERSATION
// ============================================================

function loadConversation(
    chatId
) {

    const file =
        getConversationPath(
            chatId
        );


    if (!fs.existsSync(file)) {

        return {

            chatId,

            messages: []

        };
    }


    try {

        return JSON.parse(
            fs.readFileSync(
                file,
                "utf8"
            )
        );

    } catch (error) {

        console.error(
            "Failed to load conversation:",
            error
        );


        return {

            chatId,

            messages: []

        };
    }
}


// ============================================================
// SAVE CONVERSATION
// ============================================================

function saveConversation(
    conversation
) {

    const file =
        getConversationPath(
            conversation.chatId
        );


    fs.writeFileSync(

        file,

        JSON.stringify(
            conversation,
            null,
            2
        ),

        "utf8"
    );
}


// ============================================================
// ASK AI CORE
// ============================================================

async function askAI(
    messages
) {

    const response =
        await fetch(

            AI_CORE_URL,

            {

                method: "POST",

                headers: {

                    "Content-Type":
                        "application/json"

                },

                body: JSON.stringify({

                    provider:
                        "nvidia",

                    model:
                        MODEL,

                    messages,

                    tools,

                    tool_choice:
                        "auto"

                })

            }

        );


    if (!response.ok) {

        const error =
            await response.text();


        throw new Error(

            `AI Core error ${response.status}: ${error}`

        );
    }


    const data =
        await response.json();


    console.log(
        "\n========== RAW AI CORE RESPONSE =========="
    );

    console.dir(
        data,
        {
            depth: null
        }
    );


    return data;
}


// ============================================================
// NORMALIZE AI RESPONSE
// ============================================================

function normalizeAIMessage(
    data
) {

    return {

        role:
            data.role ||
            "assistant",

        content:
            data.content ??
            null,

        toolCalls:
            data.toolCalls ||
            data.tool_calls ||
            []

    };
}


// ============================================================
// CHAT
// ============================================================

async function chat({

    chatId,

    message

}) {

    if (!chatId) {

        throw new Error(
            "chatId is required"
        );
    }


    if (!message) {

        throw new Error(
            "message is required"
        );
    }


    console.log(
        "\n========================================"
    );

    console.log(
        "CHAT:",
        chatId
    );

    console.log(
        "USER:",
        message
    );

    console.log(
        "========================================"
    );


    // --------------------------------------------------------
    // LOAD
    // --------------------------------------------------------

    const conversation =
        loadConversation(
            chatId
        );


    // --------------------------------------------------------
    // USER MESSAGE
    // --------------------------------------------------------

    conversation.messages.push({

        role:
            "user",

        content:
            message

    });


    // --------------------------------------------------------
    // WORKING MESSAGES
    // --------------------------------------------------------

    const messages = [

        {

            role:
                "system",

            content:
                SYSTEM_PROMPT

        },

        ...conversation.messages

    ];


    // ========================================================
    // AGENT LOOP
    // ========================================================

    const MAX_ROUNDS = 10;


    for (
        let round = 0;
        round < MAX_ROUNDS;
        round++
    ) {

        console.log(
            `\n========== AI ROUND ${round + 1} ==========`
        );


        const raw =
            await askAI(
                messages
            );


        const aiMessage =
            normalizeAIMessage(
                raw
            );


        console.log(
            "\nAI MESSAGE:"
        );

        console.dir(
            aiMessage,
            {
                depth: null
            }
        );


        // ====================================================
        // TOOL CALLS
        // ====================================================

        if (
            aiMessage.toolCalls &&
            aiMessage.toolCalls.length > 0
        ) {

            console.log(
                `AI requested ${aiMessage.toolCalls.length} tool(s)`
            );


            // ------------------------------------------------
            // SAVE ASSISTANT TOOL CALL
            // ------------------------------------------------

            const assistantToolMessage = {

                role:
                    "assistant",

                content:
                    null,

                toolCalls:
                    aiMessage.toolCalls

            };


            messages.push(
                assistantToolMessage
            );


            conversation.messages.push(
                assistantToolMessage
            );


            // ------------------------------------------------
            // EXECUTE TOOLS
            // ------------------------------------------------

            for (
                const toolCall
                of aiMessage.toolCalls
            ) {

                console.log(
                    "\n========== TOOL CALL =========="
                );


                console.log(
                    "Name:",
                    toolCall.name
                );


                console.dir(
                    toolCall.arguments,
                    {
                        depth: null
                    }
                );


                let result;


                try {

                    result =
                        await executeTool(

                            toolCall.name,

                            toolCall.arguments

                        );

                } catch (error) {

                    console.error(
                        "Tool error:",
                        error
                    );


                    result = {

                        success:
                            false,

                        error:
                            error.message

                    };
                }


                console.log(
                    "\n========== TOOL RESULT =========="
                );


                console.dir(
                    result,
                    {
                        depth: null
                    }
                );


                // ------------------------------------------------
                // TOOL MESSAGE
                // ------------------------------------------------

                const toolMessage = {

                    role:
                        "tool",

                    tool_call_id:
                        toolCall.id,

                    content:
                        JSON.stringify(
                            result
                        )

                };


                messages.push(
                    toolMessage
                );


                conversation.messages.push(
                    toolMessage
                );

            }


            // ------------------------------------------------
            // SAVE
            // ------------------------------------------------

            saveConversation(
                conversation
            );


            /*
             * IMPORTANT:
             *
             * Do NOT return to WhatsApp yet.
             *
             * Ask AI again so it can read
             * the tool result and generate
             * the final Darija response.
             */

            continue;
        }


        // ====================================================
        // FINAL TEXT
        // ====================================================

        if (
            typeof aiMessage.content ===
                "string" &&

            aiMessage.content.trim()
        ) {

            const reply =
                aiMessage.content.trim();


            conversation.messages.push({

                role:
                    "assistant",

                content:
                    reply

            });


            saveConversation(
                conversation
            );


            console.log(
                "\n========== FINAL ANSWER =========="
            );


            console.log(
                reply
            );


            return {

                chatId,

                reply

            };
        }


        // ====================================================
        // EMPTY RESPONSE
        // ====================================================

        console.warn(
            "AI returned an empty response."
        );


        break;
    }


    throw new Error(
        "AI did not produce a valid final reply."
    );
}


// ============================================================
// EXPORT
// ============================================================

module.exports = {

    chat,

    loadConversation,

    saveConversation

};