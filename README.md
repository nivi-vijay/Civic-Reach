# Civic Reach – AI-Powered Government Scheme Navigator

Civic Reach is an AI-powered web application designed to help citizens discover government welfare schemes based on their age, occupation, location, and income category.

The application simplifies access to government scheme information by providing plain-language explanations, personal eligibility breakdowns, required document checklists, interactive Q&A, and step-by-step application guidance in 20 languages.

## Features

- **AI-Powered Scheme Discovery:** Matches eligible Central and State government welfare schemes tailored to the user's profile.
- **Plain-Language Explanations & Simplification:** Translates complex scheme rules into clear, everyday guidance (with an option to simplify further).
- **Personal Eligibility Breakdown:** Compares official scheme criteria against the citizen's age, location, occupation, and income.
- **Document Checklists & Application Steps:** Lists required documents with interactive progress tracking alongside online and offline application steps and official portal links.
- **Interactive Scheme Q&A:** Lets users ask follow-up questions about any matched or saved scheme.
- **20-Language Support:** Supports 20 Indian and international languages with automatic regional language shortlisting based on location.
- **User Accounts & Profiles:** Supports registration, sign-in, guest access, profile saving, and shortlisted scheme bookmarks.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend:** Node.js, Express (`tsx` / `server.ts`)
- **AI Integration:** Google Gemini API (`@google/genai`)
- **Storage:** Local JSON file persistence (`data/users.json`) for user accounts, profiles, saved schemes, and document checklists

## Getting Started

**Prerequisites:** Node.js (v18+ LTS) and a [Google AI Studio Gemini API key](https://aistudio.google.com/apikey).

1. **Clone the repository:**
   ```bash
   git clone https://github.com/your-username/civic-reach.git
   cd civic-reach