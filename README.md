# Civic Reach

AI-powered government welfare scheme navigator that matches citizens with eligible Central and State schemes, provides plain-language explanations, tracks required documents, and supports 20 languages.

## Features
- **Personalized Scheme Matching:** Discovers relevant Central and State schemes based on age, occupation, location, and income category.
- **Plain-Language Guides & Simplification:** Breaks down eligibility rules, step-by-step application instructions, and official portal links.
- **Interactive Q&A & Document Checklist:** Ask follow-up questions about any scheme and track required documents.
- **20-Language Support:** Automatically highlights regional languages based on location with full UI and AI translation.
- **User Accounts & Profiles:** Register/sign in to save your citizen profile, shortlisted schemes, and checklist progress.

## Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Node.js, Express, `@google/genai`

## Run Locally

**Prerequisites:** Node.js (v18+ LTS) and a [Google AI Studio Gemini API key](https://aistudio.google.com/apikey).

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/your-username/civic-reach.git
   cd civic-reach
   npm install