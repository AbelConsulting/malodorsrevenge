(function () {
    'use strict';

    const select = document.getElementById('skin-select');
    const preview = document.getElementById('skin-preview');
    const status = document.getElementById('skin-status');

    function render() {
        const variant = SkinManager.getSkinVariant();
        select.value = variant;
        const ctx = preview.getContext('2d');
        ctx.clearRect(0, 0, preview.width, preview.height);
        const spriteName = spriteLoader.getPlayerSpriteName(variant, 'idle');
        if (spriteLoader.getSprite(spriteName)) {
            spriteLoader.createAnimation(spriteName, 4, 0.15)
                .draw(ctx, 0, 0, preview.width, preview.height, false);
        }
    }

    select.addEventListener('change', () => {
        try {
            if (!SkinManager.setSkinVariant(select.value)) {
                status.textContent = 'That skin is unavailable.';
            } else {
                status.textContent = `${select.options[select.selectedIndex].textContent} selected.`;
            }
        } catch (error) {
            console.warn('Could not save skin selection:', error);
            status.textContent = 'Could not save your skin selection.';
        }
        render();
    });

    for (const type of ['keydown', 'keyup']) {
        select.addEventListener(type, event => {
            if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'].includes(event.key)) {
                event.stopPropagation();
            }
        });
    }

    SkinManager.onChange(render);
    spriteLoader.whenReady(render);
    render();
})();
