from fastapi import WebSocket, WebSocketDisconnect, APIRouter
from typing import Dict, Set
import json
import asyncio
import structlog

logger = structlog.get_logger()
router = APIRouter()


class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, WebSocket] = {}
        self.room_connections: Dict[str, Set[str]] = {}

    async def connect(self, websocket: WebSocket, client_id: str, room: str = "general"):
        await websocket.accept()
        self.active_connections[client_id] = websocket
        if room not in self.room_connections:
            self.room_connections[room] = set()
        self.room_connections[room].add(client_id)
        logger.info("WebSocket connected", client_id=client_id, room=room)

    def disconnect(self, client_id: str):
        self.active_connections.pop(client_id, None)
        for room_clients in self.room_connections.values():
            room_clients.discard(client_id)
        logger.info("WebSocket disconnected", client_id=client_id)

    async def send_to_client(self, client_id: str, message: dict):
        ws = self.active_connections.get(client_id)
        if ws:
            try:
                await ws.send_json(message)
            except Exception as e:
                logger.error("WebSocket send failed", client_id=client_id, error=str(e))
                self.disconnect(client_id)

    async def broadcast_to_room(self, room: str, message: dict, exclude: str = None):
        client_ids = list(self.room_connections.get(room, set()))
        for client_id in client_ids:
            if client_id != exclude:
                await self.send_to_client(client_id, message)

    async def broadcast_all(self, message: dict):
        for client_id in list(self.active_connections.keys()):
            await self.send_to_client(client_id, message)


manager = ConnectionManager()


@router.websocket("/ws/{client_id}")
async def websocket_endpoint(websocket: WebSocket, client_id: str, room: str = "general"):
    await manager.connect(websocket, client_id, room)
    try:
        await manager.send_to_client(client_id, {
            "type": "connection_established",
            "client_id": client_id,
            "room": room,
        })

        while True:
            data = await websocket.receive_text()
            try:
                message = json.loads(data)
                msg_type = message.get("type", "")

                if msg_type == "ping":
                    await manager.send_to_client(client_id, {"type": "pong"})

                elif msg_type == "chat":
                    from app.agents.orchestrator import orchestrator
                    response = await orchestrator.run_receptionist(
                        message=message.get("content", ""),
                        session_id=message.get("session_id"),
                    )
                    await manager.send_to_client(client_id, {
                        "type": "chat_response",
                        "response": response["response"],
                        "session_id": response["session_id"],
                        "intent": response.get("intent"),
                    })

                elif msg_type == "join_room":
                    new_room = message.get("room", "general")
                    for room_clients in manager.room_connections.values():
                        room_clients.discard(client_id)
                    if new_room not in manager.room_connections:
                        manager.room_connections[new_room] = set()
                    manager.room_connections[new_room].add(client_id)
                    await manager.send_to_client(client_id, {"type": "room_joined", "room": new_room})

                elif msg_type == "appointment_update":
                    await manager.broadcast_to_room("staff", {
                        "type": "appointment_updated",
                        "data": message.get("data", {}),
                    }, exclude=client_id)

                elif msg_type == "triage_alert":
                    await manager.broadcast_to_room("staff", {
                        "type": "triage_alert",
                        "priority": message.get("priority"),
                        "patient_id": message.get("patient_id"),
                        "message": message.get("message"),
                    })

            except json.JSONDecodeError:
                await manager.send_to_client(client_id, {"type": "error", "message": "Invalid JSON"})

    except WebSocketDisconnect:
        manager.disconnect(client_id)
        await manager.broadcast_to_room("staff", {
            "type": "user_disconnected",
            "client_id": client_id,
        })


async def notify_appointment_update(appointment_id: str, status: str, patient_id: str):
    await manager.broadcast_to_room("staff", {
        "type": "appointment_updated",
        "appointment_id": appointment_id,
        "status": status,
        "patient_id": patient_id,
    })


async def notify_triage_alert(patient_id: str, priority: str, esi_level: int, chief_complaint: str):
    await manager.broadcast_to_room("staff", {
        "type": "triage_alert",
        "patient_id": patient_id,
        "priority": priority,
        "esi_level": esi_level,
        "chief_complaint": chief_complaint,
    })
