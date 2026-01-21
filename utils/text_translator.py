import asyncio
from googletrans import Translator

async def translate_text(src_text, src_lang, trg_lang):
    
    async with Translator() as translator:
        result = await translator.translate(src_text, src=src_lang, dest=trg_lang)
    
    return result.text

def translate(text, src, dest):
    return asyncio.run(translate_text(text, src, dest))