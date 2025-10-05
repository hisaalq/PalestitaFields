# NASA OpenAI API Setup

## Environment Configuration

To use the NASA OpenAI API in the chat feature, you need to set up your API key.

### Option 1: Environment Variable (Recommended)
Create a `.env` file in the project root:

```
OPENAI_KEY=your_nasa_openai_api_key_here
NASA_KEY=your_nasa_api_key_here
```

**Note:** The app now uses simple environment variable names without the `EXPO_PUBLIC_` prefix for easier configuration.

### Option 2: Direct Configuration
Update `app.config.js` to include your API key directly:

```javascript
export default {
  expo: {
    extra: {
      OPENAI_KEY: "your_nasa_openai_api_key_here",
      NASA_KEY: "your_nasa_api_key_here",
    },
  },
};
```

**Note:** The app automatically detects your API key from either format and will show helpful error messages if it's not configured.

## Getting Your NASA OpenAI API Key

1. Visit NASA's OpenAI service portal
2. Create an account or log in
3. Generate an API key for your application
4. Copy the key and add it to your configuration

## Features

The chat now includes:
- ✅ NASA-focused system prompt
- ✅ Specialized knowledge about satellites and Earth observation
- ✅ Agricultural applications of NASA data
- ✅ Science-based responses with NASA sources
- ✅ Optimized for farming and space technology questions

## Usage

Ask questions about:
- NASA satellite missions
- Earth observation data
- How NASA data helps farmers
- Space technology for agriculture
- Satellite imagery for crop monitoring
