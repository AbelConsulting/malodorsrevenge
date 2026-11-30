const SkinManager = (() => {
    'use strict';

    const variants = Object.freeze(['ninja1', 'ninja2', 'ninja3', 'ninja4', 'ninja5', 'ninja6']);
    const storageKey = 'chipsavage.skinVariant';
    const listeners = new Set();
    let variant;
    try { variant = localStorage.getItem(storageKey); }
    catch (error) { console.warn('[SkinManager] Could not read skin preference:', error); }
    if (!variants.includes(variant)) variant = variants[0];

    function setSkinVariant(id) {
        if (!variants.includes(id)) return false;
        if (variant === id) return true;
        localStorage.setItem(storageKey, id);
        variant = id;
        for (const listener of listeners) {
            try { listener(variant); }
            catch (error) { console.warn('[SkinManager] listener failed:', error); }
        }
        return true;
    }

    function onChange(listener) {
        if (typeof listener !== 'function') return () => {};
        listeners.add(listener);
        return () => listeners.delete(listener);
    }

    return {
        getSkinVariant: () => variant,
        getSkinVariants: () => variants.slice(),
        setSkinVariant,
        onChange
    };
})();

if (typeof window !== 'undefined') window.SkinManager = SkinManager;
