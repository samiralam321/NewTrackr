import "server-only"
import type { Word } from "./types"

/** One AI word a day, written by hand: what it means, and a line that shows you understand it. */
const WORDS: [word: string, means: string, say: string][] = [
  ["LLM", "Large Language Model. A program that has read a huge amount of text and learned to guess the next word. ChatGPT, Gemini and Claude are built on LLMs.", "An LLM predicts text, so it can sound sure and still be wrong."],
  ["Token", "The small pieces an AI cuts text into. A token is a short word or a part of a longer one, and AI services charge by the number of tokens.", "A longer prompt has more tokens, so it costs more and takes longer."],
  ["Prompt", "What you type to an AI. A clear prompt says what you want, gives the background and shows an example.", "I got better answers when I gave the model an example of the output I wanted."],
  ["Hallucination", "When an AI makes something up and says it as if it were true, like a book or a function that does not exist.", "We check the model's answers against the documents to catch hallucinations."],
  ["RAG", "Retrieval-Augmented Generation. Before answering, the AI looks things up in your own documents and uses what it finds.", "I used RAG so the chatbot answers from our college notes and not from memory."],
  ["Embedding", "A list of numbers that stands for the meaning of a text. Texts that mean similar things get numbers that are close together.", "We compare embeddings, so a search for 'fees' also finds 'tuition cost'."],
  ["Vector database", "A database that stores embeddings and quickly finds the ones closest to your question.", "The notes are stored in a vector database, and we fetch the five closest parts."],
  ["Fine-tuning", "Training a ready-made model a bit more on your own examples, so it gets better at one kind of work.", "We tried a better prompt first, because fine-tuning costs more time and data."],
  ["AI agent", "An AI that does a task in steps by itself. It decides what to do, uses tools like a browser or code, looks at the result and goes on.", "The agent can call our API, but a person approves anything that can't be undone."],
  ["Context window", "How much text a model can look at in one go: your question, the chat so far and any files.", "The report didn't fit in the context window, so we split it into parts."],
  ["Transformer", "The design behind almost all of today's language models. It looks at all the words together and learns which ones matter to each other.", "Transformers use attention, so they handle long sentences better than older RNNs."],
  ["Attention", "The part of a transformer that decides which other words to look at while working on one word.", "In 'the dog ate because it was hungry', attention links 'it' to 'dog'."],
  ["Overfitting", "When a model learns the training examples by heart and then does badly on new ones. Like learning last year's answers without understanding them.", "Training accuracy was 99% and test accuracy 70%, so the model was overfitting."],
  ["Training data", "The examples a model learns from. If they are wrong or one-sided, the model will be too.", "Most of the work in our project was cleaning the training data."],
  ["Inference", "Using a trained model to get an answer. Training happens once in a while, inference happens every time someone asks.", "Training took hours, but inference takes a few milliseconds."],
  ["Open-weight model", "A model whose learned numbers you can download and run yourself. The training data is often still not shared, so it isn't always fully open source.", "We picked an open-weight model, so student data stays on our own computer."],
  ["Temperature", "A setting that decides how random an AI's answers are. Low gives steady answers, high gives more varied ones.", "I set the temperature to 0 for marking, so answers stay almost the same each time."],
  ["Multimodal", "An AI that works with more than text, for example pictures, sound or video.", "Because the model is multimodal, users can send a photo of the error."],
  ["Parameters", "The numbers inside a model that change while it learns. '7B' in a model's name means about 7 billion of them.", "A 7B model runs on a good laptop, a 70B model usually needs a server."],
  ["GPU", "A chip that does thousands of small sums at the same time. It was made for games and is now what AI is trained on.", "The same training took hours on the CPU and minutes on a GPU."],
  ["Supervised learning", "Learning from examples that already have the right answer, like photos marked 'cat' or 'dog'.", "Spam detection is supervised learning, because the emails are labelled."],
  ["Unsupervised learning", "Finding patterns in data that has no answers with it, like grouping similar customers.", "We used K-means, which is unsupervised, to group students by study habits."],
  ["Reinforcement learning", "Learning by trying things and getting points for good results, the way you get better at a game.", "The agent got a reward for reaching the goal and learned the path by itself."],
  ["RLHF", "Reinforcement Learning from Human Feedback. People rate a model's answers, and it learns to give the kind they prefer.", "RLHF is a big part of why chatbots are polite and follow instructions."],
  ["Neural network", "Layers of simple calculations joined together. Each connection has a weight that changes as the network learns.", "Our network has two hidden layers and tells apart ten handwritten digits."],
  ["Gradient descent", "How models learn: measure the mistake, change the numbers a little in the direction that makes it smaller, and repeat.", "The loss jumped up and down, so I made the gradient descent steps smaller."],
  ["Epoch", "One full pass through all the training examples. Models usually need several.", "After ten epochs the test score stopped improving, so I stopped training."],
  ["Zero-shot", "Asking a model to do something without giving it any example first.", "Zero-shot worked for simple reviews, but sarcasm needed a few examples."],
  ["Few-shot", "Putting a few solved examples in the prompt, so the model copies the pattern.", "Three examples in the prompt fixed the output format. That's few-shot."],
  ["Chain of thought", "Letting a model work through a problem step by step before it gives the answer. It helps with maths and logic.", "With step-by-step reasoning the model made fewer mistakes in word problems."],
  ["MCP", "Model Context Protocol. A common way to connect AI apps to tools and data, so each tool doesn't need its own special code.", "We wrote one MCP server, and different AI apps can use it."],
  ["Function calling", "When a model answers with 'run this function with these values', and your code runs it. The model itself runs nothing.", "Function calling lets the bot check live marks through our own API."],
  ["Guardrails", "Checks around an AI that stop bad inputs or outputs, such as private data or harmful advice.", "Our guardrails block phone numbers before the text reaches the model."],
  ["Prompt injection", "An attack where hidden text, for example on a web page, tricks an AI into following someone else's instructions.", "We treat web pages as data and not as commands, because of prompt injection."],
  ["Benchmark", "A fixed test used to compare models. A high score helps, but it doesn't prove the model is good at your task.", "The benchmark looked great, but we also tested it on 50 of our own questions."],
  ["Deepfake", "A fake photo, video or voice of a real person made with AI.", "Before sharing a shocking video, look for the original source. It may be a deepfake."],
  ["Diffusion model", "The kind of AI behind many image generators. It starts with random dots and removes the noise step by step until a picture appears.", "Diffusion models learn to remove noise, and that's how they create new images."],
  ["Computer vision", "Teaching computers to understand pictures and video, like reading number plates or finding faces.", "Our attendance project uses computer vision to count students in a photo."],
  ["NLP", "Natural Language Processing. Everything computers do with human language: translating, summarising, finding the mood of a review.", "Sentiment analysis on tweets is a good first NLP project."],
  ["Transfer learning", "Taking a model that already learned one thing and using it to learn something similar, with far less data.", "We had only 500 images, so we used transfer learning on a trained network."],
  ["Quantization", "Storing a model's numbers with less detail so it gets smaller and faster, with a small loss in quality.", "After quantization to 4 bits, the model ran on my laptop."],
  ["Distillation", "Teaching a small model to copy the answers of a big one. It becomes nearly as good and much cheaper to run.", "The phone app uses a distilled model, because the big one is too slow."],
  ["Bias", "When an AI treats some people unfairly because its training data did. For example, a hiring tool that prefers one group.", "We checked the results for men and women separately to look for bias."],
  ["Precision and recall", "Precision: of everything the model marked, how much was right? Recall: of everything it should have found, how much did it find?", "For a disease test recall matters more, because missing a patient is worse."],
  ["Confusion matrix", "A small table that shows which classes a model mixes up, and how often.", "The confusion matrix showed that our model often reads 4 as 9."],
  ["MLOps", "Everything needed to keep a model working after it is built: putting it online, watching it and updating it.", "Building the model took a week. The MLOps part is what keeps it useful."],
  ["Mixture of Experts", "A big model made of many smaller parts, where only a few are used for each word. That makes it faster to run.", "With Mixture of Experts only some of the parameters work on each token."],
  ["Edge AI", "Running AI on the device itself, like a phone or camera, and not on a server far away. It is quick and keeps data private.", "Face unlock is Edge AI: it works without internet."],
  ["Vibe coding", "Making software by describing it to an AI and accepting the code without really reading it. Fun for trying ideas, risky for real products.", "I use AI for a first draft, but I read and test every line I submit."],
  ["Synthetic data", "Made-up examples that look like real ones, used when real data is too little or too private.", "We trained on synthetic patient records, so no real person's data was used."],
]

/** Every word has its turn before one comes back */
export function wordFor(day: string): Word {
  const [word, means, say] = WORDS[Math.floor(Date.parse(day) / 86_400_000) % WORDS.length]
  return { word, means, say }
}
