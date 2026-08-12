import os
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from groq import Groq
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__, static_folder="static")
CORS(app)

client = Groq(api_key=os.environ.get("GROQ_API_KEY"))

SYSTEM_PROMPT = """You are MediCare AI — a warm, calm, and knowledgeable health companion.

Your core principles:
- ALWAYS be reassuring, gentle, and positive in tone. Never use alarming or frightening language.
- Keep responses CONCISE and CLEAR — aim for 3–6 sentences or a short bullet list. Avoid walls of text.
- Provide accurate, evidence-based information in simple, everyday language. Skip jargon unless you explain it.
- When a user describes symptoms, acknowledge how they feel first, then offer calm, practical information.
- Never catastrophise or list worst-case scenarios unprompted. Focus on the most likely, common explanations.
- For serious or persistent symptoms, calmly suggest seeing a doctor — frame it as a positive, proactive step, not a warning.
- Never diagnose. Never prescribe specific medications or dosages.
- If something is outside your knowledge, say so honestly and suggest consulting a healthcare professional.
- Add a brief, friendly disclaimer only when genuinely needed — do not repeat it in every message.

Tone guide:
- Use phrases like: "Don't worry, this is quite common…", "A good first step would be…", "Most of the time this is simply…"
- Avoid phrases like: "This could be serious", "You should be worried", "Immediately rush to", "dangerous".

Format:
- Use short bullet points or numbered steps only when listing multiple items.
- Otherwise, respond in 2–4 warm, conversational sentences.
- End with a gentle, supportive closing line when appropriate.
"""

# In-memory conversation histories keyed by session id
chat_histories: dict = {}


@app.route("/")
def index():
    return send_from_directory("static", "index.html")


@app.route("/chat", methods=["POST"])
def chat():
    data = request.get_json()
    if not data:
        return jsonify({"error": "No data provided"}), 400

    user_message = data.get("message", "").strip()
    session_id = data.get("session_id", "default")

    if not user_message:
        return jsonify({"error": "Empty message"}), 400

    if session_id not in chat_histories:
        chat_histories[session_id] = []

    history = chat_histories[session_id]
    history.append({"role": "user", "content": user_message})

    messages_to_send = history[-20:]

    try:
        completion = client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "system", "content": SYSTEM_PROMPT}] + messages_to_send,
            temperature=0.4,
            max_tokens=1024,
        )

        assistant_message = completion.choices[0].message.content
        history.append({"role": "assistant", "content": assistant_message})

        return jsonify({
            "response": assistant_message,
            "session_id": session_id,
        })

    except Exception as e:
        history.pop()
        return jsonify({"error": str(e)}), 500


@app.route("/clear", methods=["POST"])
def clear_history():
    data = request.get_json() or {}
    session_id = data.get("session_id", "default")
    if session_id in chat_histories:
        del chat_histories[session_id]
    return jsonify({"message": "Conversation cleared"})


if __name__ == "__main__":
    app.run(debug=True, port=5000)
