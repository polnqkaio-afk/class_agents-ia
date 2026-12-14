import { CanvasError, createCanvas, joinSession } from "@microsoft/copilot-sdk/extension";
import manifest from "./extension.json" with { type: "json" };
import {
    ANIMATIONS,
    closeCanvasServer,
    getCanvasState,
    isAnimationUpdate,
    startCanvasServer,
    updateCanvasState,
} from "./renderer.mjs";

const animationNames = Object.keys(ANIMATIONS);

const actionHandlers = {
    set_animation: async ({ instanceId, input }) => {
        if (!isAnimationUpdate(input)) {
            throw new CanvasError("INVALID_INPUT", "Informe uma animação e controles válidos.");
        }
        const state = updateCanvasState(instanceId, input);
        if (!state) {
            throw new CanvasError("CANVAS_NOT_OPEN", "Abra o estúdio antes de alterar a animação.");
        }
        return state;
    },
    get_animation_data: async ({ input }) => {
        if (!input || !animationNames.includes(input.animation)) {
            throw new CanvasError("UNKNOWN_ANIMATION", "A animação solicitada não existe.");
        }
        return {
            animation: input.animation,
            ...ANIMATIONS[input.animation],
            frameSize: { width: 24, height: 24 },
        };
    },
};

const [declaration] = manifest.canvases;

await joinSession({
    canvases: {
        definitions: [
            createCanvas({
                ...declaration,
                actions: declaration.actions.map((action) => {
                    const handler = actionHandlers[action.name];
                    if (typeof handler !== "function") {
                        throw new Error(`No handler for action "${action.name}" declared in extension.json`);
                    }
                    return { ...action, handler };
                }),
                open: async ({ instanceId, session }) => {
                    try {
                        const server = await startCanvasServer(instanceId);
                        return { title: declaration.displayName, url: server.url };
                    } catch (error) {
                        await session.log(`Falha ao iniciar o estúdio de animações: ${error.message}`, { level: "error" });
                        throw new CanvasError("SERVER_START_FAILED", "Não foi possível iniciar o estúdio de animações.");
                    }
                },
                onClose: async ({ instanceId }) => {
                    await closeCanvasServer(instanceId);
                },
            }),
        ],
    },
});
