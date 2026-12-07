import {requireValue} from './storage.mjs';

// Only a reviewer writes listing copy; each immutable edition owns its translations.
export function listingTranslations(input) {
  requireValue(input && typeof input === 'object' && !Array.isArray(input),400,'翻译资料无效');
  const result = {};
  for (const [locale, fields] of Object.entries(input)) {
    requireValue(['zh-CN','en','ja'].includes(locale) && fields &&
      typeof fields.title === 'string' && fields.title.trim() && fields.title.length <= 260 &&
      typeof fields.description === 'string' && fields.description.length <= 8000 &&
      Array.isArray(fields.tags) && fields.tags.length <= 12 &&
      fields.tags.every(tag => typeof tag === 'string' && tag.length <= 120),400,'译文格式无效');
    result[locale] = {title:fields.title.trim(), description:fields.description.trim(), tags:fields.tags};
  }
  requireValue(Object.keys(result).length > 0,400,'缺少译文');
  return result;
}
