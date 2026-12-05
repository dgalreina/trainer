/** El Markdown del chat vive en `packages/shared`: el servidor también lo necesita para preparar lo que se lee en voz alta. */
export { parseBlocks, parseInline, tidyPartial, type Block, type Inline } from '@trainer/shared';
