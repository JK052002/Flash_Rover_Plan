import { useState, useRef, useCallback, useEffect } from 'react';
import { io, Socket } from "socket.io-client";
import { RoverData } from '../src/types'; // <-- FIX: Corrected the import path

const JETSON_BACKEND_URL = import.meta.env.VITE_JETSON_BACKEND_URL;

// Define types for clarity
export type ConnectionStatus = 'DISCONNECTED' | 'CONNECTING' | 'WAITING_FOR_ROVER' | 'CONNECTED_TO_ROVER' | 'ERROR';
export type CommandResponse = { status: 'success' | 'error', message: string };

const initialRoverData: RoverData = {
    position: null,
    heading: 0,
    battery: -1,
    status: 'disarmed',
    mode: 'UNKNOWN',
    rtk_status: 'N/A',
    signal_strength: 'N/A',
    current_waypoint_id: null,
    rc_connected: false,
    // --- UI Defaults ---
    hrms: '0.000',
    vrms: '0.000',
    imu_status: 'UNALIGNED',
    activeWaypointIndex: null,
    completedWaypointIds: [],
    distanceToNext: 0,
};


export const useRoverConnection = () => {
    const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('DISCONNECTED');
    const [roverData, setRoverData] = useState<RoverData>(initialRoverData);

    const socketRef = useRef<Socket | null>(null);

    const connect = useCallback(() => {
        if (socketRef.current?.connected) return;
        setConnectionStatus('CONNECTING');
        console.log(`Attempting to connect to backend at ${JETSON_BACKEND_URL}...`);

        if (socketRef.current) socketRef.current.disconnect();

        const socket = io(JETSON_BACKEND_URL, {
            transports: ['websocket'],
            reconnectionAttempts: 3,
            timeout: 5000,
        });
        socketRef.current = socket;

        socket.on('connect', () => {
            console.log('Successfully connected to backend server.');
            setConnectionStatus('WAITING_FOR_ROVER');
        });

        socket.on('disconnect', () => {
            console.warn('Disconnected from backend server.');
            setConnectionStatus('DISCONNECTED');
            setRoverData(initialRoverData);
        });

        socket.on('connect_error', (err) => {
            console.error('Connection Error:', err.message);
            setConnectionStatus('ERROR');
            socket.disconnect();
        });

        socket.on('connection_status', (data: { status: ConnectionStatus, message?: string}) => {
            console.log("Backend connection status:", data.status);
            setConnectionStatus(data.status);
            if(data.status === 'ERROR') console.error("Backend Error:", data.message);
        });

        socket.on('rover_data', (data: RoverData) => {
            setRoverData(data);
        });

    }, []);

    const disconnect = useCallback(() => {
        if (socketRef.current) {
            socketRef.current.disconnect();
            socketRef.current = null;
            setConnectionStatus('DISCONNECTED');
            setRoverData(initialRoverData);
            console.log("User disconnected.");
        }
    }, []);

    const sendCommand = useCallback((command: object) => {
        if (socketRef.current?.connected && connectionStatus === 'CONNECTED_TO_ROVER') {
            socketRef.current.emit('send_command', command);
        } else {
            console.warn("Cannot send command: Not connected to rover.", {status: connectionStatus});
        }
    }, [connectionStatus]);

    const addCommandResponseListener = useCallback((callback: (response: CommandResponse) => void) => {
        const socket = socketRef.current;
        if (socket) {
            socket.on('command_response', callback);
            return () => socket.off('command_response', callback);
        }
        return () => {};
    }, []);


    useEffect(() => {
        return () => {
            if (socketRef.current) socketRef.current.disconnect();
        };
    }, []);

    return { 
        connectionStatus, 
        roverData, 
        connect, 
        disconnect, 
        sendCommand,
        addCommandResponseListener
    };
};