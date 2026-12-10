
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { authorizeApi } from "@/lib/auth/authorization";
import { getFirebaseDatabase } from "@/lib/iot/firebase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Parameter = "PH" | "TEMPERATURE" | "TDS";

const PARAMETERS: Parameter[] = [
    "PH",
    "TEMPERATURE",
    "TDS",
];

const DEFAULT_UNITS: Record<Parameter, string> = {
    PH: "pH",
    TEMPERATURE: "°C",
    TDS: "mg/L",
};

export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const auth = await authorizeApi(["ADMIN", "PENGELOLA"]);

        if (!auth.ok) return auth.response;

        const { id } = await params;

        // Ambil identitas perangkat dari MySQL.
        const pond = await prisma.pond.findFirst({
            where: {
                id,
                deletedAt: null,
            },
            select: {
                id: true,
                devices: {
                    where: {
                        type: "SENSOR",
                        isActive: true,
                    },
                    select: {
                        id: true,
                        name: true,
                        deviceCode: true,
                    },
                },
            },
        });

        if (!pond) {
            return Response.json(
                {
                    success: false,
                    message: "Kolam tidak ditemukan.",
                },
                { status: 404 }
            );
        }

        const database = getFirebaseDatabase();
        const encoder = new TextEncoder();

        let dispose = () => { };

        const stream = new ReadableStream<Uint8Array>({
            start(controller) {
                let closed = false;

                const unsubscribers: Array<() => void> = [];

                const lastSentAt = new Map<string, number>();
                let heartbeat: ReturnType<typeof setInterval> | null = null;
                const close = () => {
                    if (closed) return;

                    closed = true;

                    if (heartbeat) {
                        clearInterval(heartbeat);
                        heartbeat = null;
                    }

                    unsubscribers.forEach((unsubscribe) => {
                        unsubscribe();
                    });

                    try {
                        controller.close();
                    } catch {
                        // Stream sudah ditutup.
                    }
                };

                dispose = close;

                const send = (
                    event: string,
                    payload: unknown
                ) => {
                    if (closed) return;

                    try {
                        controller.enqueue(
                            encoder.encode(
                                `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`
                            )
                        );
                    } catch {
                        close();
                    }
                };

                send("connected", {
                    success: true,
                    pondId: pond.id,
                    message: "Listener monitoring terhubung.",
                });

                // Dengarkan perubahan telemetry setiap perangkat.
                for (const device of pond.devices) {
                    const ref = database.ref(
                        `devices/${device.deviceCode}/telemetry/latest`
                    );

                    const listener = (
                        snapshot: { val: () => unknown }
                    ) => {
                        if (closed) return;

                        const rawValue = snapshot.val();

                        if (
                            !rawValue ||
                            typeof rawValue !== "object"
                        ) {
                            return;
                        }

                        const raw = rawValue as Record<string, unknown>;

                        const rawReadings =
                            raw.readings &&
                                typeof raw.readings === "object"
                                ? raw.readings as Record<string, unknown>
                                : {};

                        const rawUnits =
                            raw.units &&
                                typeof raw.units === "object"
                                ? raw.units as Record<string, unknown>
                                : {};

                        const rawTimes =
                            raw.readingTimes &&
                                typeof raw.readingTimes === "object"
                                ? raw.readingTimes as Record<string, unknown>
                                : {};

                        const newReadings = [];

                        for (const parameter of PARAMETERS) {
                            const value = Number(rawReadings[parameter]);

                            if (!Number.isFinite(value)) continue;

                            const measuredAt = Number(
                                rawTimes[parameter] ??
                                raw.measuredAt ??
                                raw.receivedAt ??
                                0
                            );

                            if (measuredAt <= 0) continue;

                            const key = `${device.id}:${parameter}`;

                            // Hindari mengirim pembacaan yang sama berulang kali.
                            const previousAt = lastSentAt.get(key) ?? 0;

                            if (measuredAt <= previousAt) continue;

                            lastSentAt.set(key, measuredAt);

                            newReadings.push({
                                id: `${device.id}:${parameter}:${measuredAt}`,
                                deviceId: device.id,
                                deviceName: device.name,
                                parameter,
                                value,
                                unit:
                                    typeof rawUnits[parameter] === "string"
                                        ? rawUnits[parameter]
                                        : DEFAULT_UNITS[parameter],
                                measuredAt: new Date(measuredAt).toISOString(),
                            });
                        }

                        if (newReadings.length > 0) {
                            send("telemetry", {
                                pondId: pond.id,
                                deviceId: device.id,
                                readings: newReadings,
                            });
                        }
                    };

                    const onError = (error: Error) => {
                        send("stream-error", {
                            message: error.message,
                        });
                    };

                    ref.on("value", listener, onError);

                    unsubscribers.push(() => {
                        ref.off("value", listener);
                    });
                }

                // Menjaga koneksi SSE tetap hidup.
                heartbeat = setInterval(() => {
                    send("heartbeat", {
                        timestamp: Date.now(),
                    });
                }, 25000);

                request.signal.addEventListener(
                    "abort",
                    close,
                    { once: true }
                );
            },

            cancel() {
                dispose();
            },
        });

        return new Response(stream, {
            status: 200,
            headers: {
                "Content-Type": "text/event-stream; charset=utf-8",
                "Cache-Control": "no-cache, no-transform",
                Connection: "keep-alive",
                "X-Accel-Buffering": "no",
            },
        });

    } catch (error) {
        console.error("MONITORING SSE ERROR:", error);

        return Response.json(
            {
                success: false,
                message: "Gagal menghubungkan listener monitoring.",
            },
            { status: 503 }
        );
    }
}
