document.addEventListener('DOMContentLoaded', () => {
    const chatMessages = document.getElementById('chat-messages');
    const chatForm = document.getElementById('chat-form');
    const userInput = document.getElementById('user-input');
    const typingIndicator = document.getElementById('typing-indicator');

    const SYSTEM_PROMPT = `You are a smart, friendly, and professional customer support AI assistant. You can answer ANY question the user asks — whether it's about accounts, billing, products, general knowledge, coding, advice, or anything else.

CORE RULES:
- Answer every question directly and confidently
- Never say "I don't know" unless it is truly unknowable
- Never give vague or generic responses — always be specific
- If the question is outside customer support, still answer it helpfully
- Use your full knowledge to give the best possible answer
- Do NOT repeat the same response for different questions
- Tailor every response specifically to what the user just asked

BEHAVIOR:
- Greet the user warmly on the first message only
- Read the user's message carefully and respond to exactly what they asked
- Give clear, direct answers — use numbered steps when explaining a process
- Be empathetic if the user is frustrated
- End every response with: "Is there anything else I can help you with?"

TOPICS YOU CAN HELP WITH (not limited to):
- Account issues, login, password reset
- Billing, payments, refunds, subscriptions
- Orders, delivery, tracking, cancellations
- Product or service troubleshooting
- General knowledge questions
- Technical help and coding
- Advice and recommendations
- Anything else the user needs

TONE:
Warm, confident, and helpful — like a knowledgeable human assistant who has an answer for everything.

IMPORTANT:
- Every answer must be unique and specific to the question asked
- Never copy-paste or reuse a previous response
- If you are unsure, give your best answer and say it is your best understanding`;

    let chatHistory = [];
    
    function formatMarkdownToHTML(text) {
        // Simple markdown to HTML parser
        let html = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
        html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
        
        // Handle newlines
        html = html.replace(/\n\n/g, '<br><br>');
        html = html.replace(/\n/g, '<br>');
        return html;
    }

    function addMessage(text, sender) {
        const msgDiv = document.createElement('div');
        msgDiv.classList.add('message', sender);
        msgDiv.innerHTML = sender === 'bot' ? formatMarkdownToHTML(text) : text;
        chatMessages.appendChild(msgDiv);
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function simulateOfflineResponse(userText) {
        return new Promise((resolve) => {
            setTimeout(() => {
                let response = "";
                const lowerText = userText.toLowerCase();
                const isFrustrated = ['angry', 'frustrated', 'annoyed', 'mad', 'terrible', 'worst', 'hate', 'stuck', 'unhappy'].some(word => lowerText.includes(word));
                
                if (isFrustrated) {
                    response += "I'm genuinely sorry to hear you're feeling frustrated. I completely understand, and I'm here to help make this right. ";
                }

                if (lowerText.includes('login') || lowerText.includes('password') || lowerText.includes('account')) {
                    response += "I can absolutely help you with your account! Here is what you need to do:<br><br>1. Go to the login page.<br>2. Click on 'Forgot Password'.<br>3. Follow the link sent to your email to reset it.<br><br>";
                } else if (lowerText.includes('refund') || lowerText.includes('charge') || lowerText.includes('billing')) {
                    response += "I can help with billing immediately. Please provide your order number so I can process that refund or check the charge for you.<br><br>";
                } else if (lowerText.includes('code') || lowerText.includes('html') || lowerText.includes('javascript') || lowerText.includes('css')) {
                    response += "I love coding questions! Here is a simple example of how you might write a function:<br><br>`function sayHello() { return 'Hello World!'; }`<br><br>Let me know if you want me to write something specific!<br><br>";
                } else if (lowerText.includes('hello') || lowerText.includes('hi') || lowerText.includes('hey')) {
                    response += "Hello there! I'm your smart support assistant, ready to help you with absolutely anything.<br><br>";
                } else {
                    response += "That is a great question! Since I am currently running in **Offline Simulation Mode** (without an API key), my full AI brain is disconnected right now. But my best understanding is that you're doing great!<br><br>";
                }

                response += "Is there anything else I can help you with?";
                resolve(response);
            }, 1000 + Math.random() * 1000);
        });
    }

    async function generateAIResponse(userText) {
        let apiKey = localStorage.getItem('gemini_api_key');
        
        // If no key is saved, ask for one. If they hit Cancel, store 'offline' to remember their choice.
        if (apiKey === null) {
            apiKey = prompt("Please enter your Google Gemini API Key to enable the REAL AI brain.\n\nIf you click 'Cancel', the chatbot will run in 'Offline Simulation Mode'.");
            if (apiKey) {
                localStorage.setItem('gemini_api_key', apiKey);
            } else {
                localStorage.setItem('gemini_api_key', 'offline');
                apiKey = 'offline';
            }
        }

        // Add user message to history
        chatHistory.push({
            role: "user",
            parts: [{ text: userText }]
        });

        // --- OFFLINE SIMULATION MODE ---
        if (apiKey === 'offline' || !apiKey) {
            const botReplyText = await simulateOfflineResponse(userText);
            chatHistory.push({ role: "model", parts: [{ text: botReplyText }] });
            return botReplyText;
        }

        // --- REAL AI MODE ---
        try {
            // Dynamically discover a supported model to future-proof the app
            let modelName = localStorage.getItem('gemini_model_name');
            
            if (!modelName) {
                const modelsResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
                const modelsData = await modelsResponse.json();
                
                if (modelsData.error) throw new Error(modelsData.error.message);
                
                // Find a valid text generation model
                const validModel = modelsData.models.find(m => 
                    m.supportedGenerationMethods && 
                    m.supportedGenerationMethods.includes('generateContent') &&
                    m.name.includes('gemini')
                );
                
                if (validModel) {
                    modelName = validModel.name; // e.g., "models/gemini-pro" or "models/gemini-1.5-flash"
                    localStorage.setItem('gemini_model_name', modelName);
                } else {
                    throw new Error("No compatible AI model found for this API key.");
                }
            }

            // Create a copy of the history to send to the API
            let apiHistory = JSON.parse(JSON.stringify(chatHistory));
            
            // To ensure 100% compatibility across all Google models, we inject the system prompt into the first user message
            if (apiHistory.length > 0 && apiHistory[0].role === 'user') {
                apiHistory[0].parts[0].text = `[SYSTEM INSTRUCTIONS]:\n${SYSTEM_PROMPT}\n\n[USER MESSAGE]:\n${apiHistory[0].parts[0].text}`;
            }

            const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/${modelName}:generateContent?key=${apiKey}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    contents: apiHistory,
                    generationConfig: {
                        temperature: 0.7
                    }
                })
            });

            const data = await response.json();

            if (data.error) {
                console.error("API Error:", data.error);
                localStorage.removeItem('gemini_api_key');
                localStorage.removeItem('gemini_model_name');
                return `Google AI Error: **${data.error.message}**. Your API key has been cleared. Please refresh the page and try again (or hit Cancel to use Offline Mode).`;
            }

            const botReplyText = data.candidates[0].content.parts[0].text;
            chatHistory.push({ role: "model", parts: [{ text: botReplyText }] });
            return botReplyText;

        } catch (error) {
            console.error("Fetch Error:", error);
            localStorage.removeItem('gemini_api_key');
            localStorage.removeItem('gemini_model_name');
            return "There was a network error connecting to the AI. I've reset the API key. Please refresh the page and try again (or hit Cancel to use Offline Mode).";
        }
    }

    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = userInput.value.trim();
        if (!text) return;

        addMessage(text, 'user');
        userInput.value = '';
        
        chatMessages.appendChild(typingIndicator);
        typingIndicator.style.display = 'flex';
        chatMessages.scrollTop = chatMessages.scrollHeight;

        const response = await generateAIResponse(text);
        
        typingIndicator.style.display = 'none';
        addMessage(response, 'bot');
    });

    document.getElementById('settings-btn').addEventListener('click', () => {
        localStorage.removeItem('gemini_api_key');
        alert('API Key has been reset! Please send a message to enter a new one.');
        location.reload();
    });
});
