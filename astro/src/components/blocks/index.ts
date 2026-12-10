/**
 * Block components, found automatically: src/components/blocks/<type>/Block.astro,
 * <type> = the block type's name in the CMS (a block's `type` in the API).
 * A new block type needs only its folder; <Blocks> renders it.
 */
const modules = import.meta.glob<{ default: any }>("./*/Block.astro", { eager: true });

export const blockComponents: Record<string, any> = Object.fromEntries(
  Object.entries(modules).map(([path, module]) => [path.split("/")[1], module.default]),
);
