import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import LeftSidebar from './components/LeftSidebar';
import MapView from './components/MapView';
import PlanControls from './components/plan/PlanControls';
import QGCWaypointTable from './components/plan/QGCWaypointTable';
import LiveReportView from './components/live/LiveReportView';
import MissionLogs from './components/MissionLogs';
import { Waypoint, ViewMode, RoverData } from './types';
import { toQGCWPL110 } from './utils/missionParser';
import { useRoverConnection } from './hooks/useRoverConnection';
import { useMissionLogs } from './hooks/useMissionLogs';
import { calculateDistancesForMission } from './utils/geo';
import ConnectionError from './components/ConnectionError';
import CommandErrorModal from './components/CommandErrorModal';
import ServoControlPanel from './components/plan/ServoControlPanel';

type CommandError = {
  title: string;
  message: string;
  causes: string[];
};

const App: React.FC = () => {
  const [viewMode, setViewMode] = useState<ViewMode>('dashboard');
  const [missionWaypoints, setMissionWaypoints] = useState<Waypoint[]>([]);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const uploadInitiatedRef = useRef(false);
  const [currentMissionFileName, setCurrentMissionFileName] = useState<string | null>(null);
  const [commandError, setCommandError] = useState<CommandError | null>(null);
  const [selectedWaypointIds, setSelectedWaypointIds] = useState<number[]>([]);

  const { missionLogs, getActiveLogEntries } = useMissionLogs();
  const {
    connectionStatus,
    roverData,
    connect,
    disconnect,
    sendCommand,
    addCommandResponseListener,
  } = useRoverConnection();

  useEffect(() => {
    if (connectionStatus === 'CONNECTED_TO_ROVER' && addCommandResponseListener) {
      const removeListener = addCommandResponseListener((response) => {
        if (response.status === 'error') {
          let causes = ['The vehicle is not in a state to accept this command.', 'Check vehicle logs for more details.'];
          if (response.message.includes("is not armable")) {
              causes = ["Vehicle's pre-arm checks failed (e.g., GPS lock, IMU calibration).", "Safety switch on the vehicle may not be pressed.", "Review the vehicle's pre-arm check list."];
          } else if (response.message.includes("Mode")) {
              causes = ["The vehicle cannot switch to this mode in its current state.", "The requested mode may not be available for this vehicle type."];
          }
          setCommandError({ title: 'Command Rejected by Vehicle', message: response.message, causes });
        }
      });
      return () => removeListener();
    }
  }, [connectionStatus, addCommandResponseListener]);

  const handleArmDisarm = () => {
    if (roverData.status === 'armed') {
      sendCommand({ command: 'SET_MODE', mode: 'HOLD' });
      return;
    }
    if (!isConnectedToRover) {
      setCommandError({ title: 'Rover Not Connected', message: 'A stable connection to the rover is required before arming.', causes: ['Click the "CONNECT" button.', 'Verify the Jetson backend is running.', 'Check Wi-Fi and network settings.'], });
      return;
    }
    const { mode } = roverData;
    if ((mode === 'AUTO' || mode === 'GUIDED') && missionWaypoints.length === 0) {
      setCommandError({ title: 'Mission Not Loaded', message: 'A mission file must be loaded to arm in AUTO or GUIDED mode.', causes: ['Go to the "Edit Plan" tab and upload a valid mission file.'], });
      return;
    }
    if (mode === 'MANUAL' && !roverData.rc_connected) {
      setCommandError({ title: 'RC Transmitter Not Detected', message: 'A remote control signal is required to arm in MANUAL mode.', causes: ['Turn on your RC transmitter.', 'Ensure the RC receiver is properly connected and bound to the transmitter.'], });
      return;
    }
    sendCommand({ command: 'ARM_DISARM', arm: true });
  };

  const handleWaypointSelectionChange = (id: number, isSelected: boolean) => {
    setSelectedWaypointIds(prev => isSelected ? [...prev, id] : prev.filter(selectedId => selectedId !== id));
  };

  const handleSelectAll = () => {
    if (selectedWaypointIds.length === missionWaypoints.length) {
      setSelectedWaypointIds([]);
    } else {
      setSelectedWaypointIds(missionWaypoints.map(wp => wp.id));
    }
  };

  const handleApplyServoCommand = (servoNo: number, pwm: number, action: string, selectedIds: 'all' | number[]) => {
    const targetIds = selectedIds === 'all' ? missionWaypoints.map(wp => wp.id) : selectedIds;
    let updatedWaypoints = [...missionWaypoints];

    if (action === 'WP Mark') {
      updatedWaypoints = missionWaypoints.map(wp => {
        if (targetIds.includes(wp.id)) {
          return { ...wp, command: 'DO_SET_SERVO', param1: servoNo, param2: pwm, action: action };
        }
        return wp;
      });
    } else if (action === 'Full Line' && targetIds.length > 0) {
      const firstWaypointIndex = missionWaypoints.findIndex(wp => wp.id === targetIds[0]);
      const lastWaypointIndex = missionWaypoints.findIndex(wp => wp.id === targetIds[targetIds.length - 1]);

      if (firstWaypointIndex !== -1) {
        const servoOnCommand: Waypoint = {
          ...missionWaypoints[firstWaypointIndex],
          id: missionWaypoints[firstWaypointIndex].id,
          command: 'DO_SET_SERVO',
          param1: servoNo,
          param2: 2000, // PWM for "ON"
          action: 'Start Spray',
        };
        updatedWaypoints[firstWaypointIndex] = servoOnCommand;
      }

      if (lastWaypointIndex !== -1 && lastWaypointIndex + 1 < updatedWaypoints.length) {
        const servoOffCommand: Waypoint = {
          ...updatedWaypoints[lastWaypointIndex + 1],
          id: updatedWaypoints[lastWaypointIndex + 1].id,
          command: 'DO_SET_SERVO',
          param1: servoNo,
          param2: 1000, // PWM for "OFF"
          action: 'Stop Spray',
        };
        updatedWaypoints[lastWaypointIndex + 1] = servoOffCommand;
      }
    }
    setMissionWaypoints(updatedWaypoints);
    setSelectedWaypointIds([]);
  };

  const handleToggleFullScreen = () => { if (!document.fullscreenElement) { document.documentElement.requestFullscreen(); } else if (document.exitFullscreen) { document.exitFullscreen(); } };
  const handleToggleConnection = () => { if (connectionStatus === 'DISCONNECTED' || connectionStatus === 'ERROR') { connect(); } else { disconnect(); } };
  const handleChangeMode = (mode: string) => sendCommand({ command: 'SET_MODE', mode: mode });
  const handleMapClick = (lat: number, lng: number) => console.log(`Map clicked at: ${lat}, ${lng}`);
  const handleUploadInitiated = () => { if (document.fullscreenElement) uploadInitiatedRef.current = true; };
  const handleMissionUpload = (waypoints: Waypoint[], fileName: string) => { setMissionWaypoints(calculateDistancesForMission(waypoints)); setCurrentMissionFileName(fileName); };
  const handleClearMission = () => { setMissionWaypoints([]); setCurrentMissionFileName(null); };
  const handleDeleteWaypoint = (id: number) => { setMissionWaypoints(prev => calculateDistancesForMission(prev.filter(wp => wp.id !== id))); setSelectedWaypointIds(prev => prev.filter(sid => sid !== id)); };
  const handleUpdateWaypoint = (id: number, newValues: Partial<Omit<Waypoint, 'id'>>) => setMissionWaypoints(prev => prev.map(wp => (wp.id === id ? { ...wp, ...newValues } : wp)));
  const handleUpdateWaypointPosition = (waypointId: number, newPosition: { lat: number, lng: number }) => { setMissionWaypoints(prev => calculateDistancesForMission(prev.map(wp => wp.id === waypointId ? { ...wp, ...newPosition } : wp))); };
  const handleNewMissionDrawn = (points: { lat: number, lng: number }[]) => { const newWaypoints: Waypoint[] = points.map((p, index) => ({ id: index + 1, command: 'WAYPOINT', lat: p.lat, lng: p.lng, alt: 50, frame: 3 })); handleMissionUpload(newWaypoints, `Drawn Mission - ${new Date().toLocaleTimeString()}`); };
  const handleExportMission = () => { if (missionWaypoints.length === 0) return alert("No mission to export."); const blob = new Blob([toQGCWPL110(missionWaypoints)], { type: 'text/plain;charset=utf-8' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'mission.waypoints'; link.click(); };

  const isConnectedToRover = connectionStatus === 'CONNECTED_TO_ROVER';

  const uiRoverData: RoverData = isConnectedToRover ? {
      ...roverData,
      activeWaypointIndex: roverData.current_waypoint_id,
  } : {
      position: null, heading: 0, battery: -1, status: 'disarmed', mode: 'UNKNOWN', rtk_status: 'N/A',
      signal_strength: 'N/A', current_waypoint_id: null, rc_connected: false, hrms: '0.000',
      vrms: '0.000', imu_status: 'UNALIGNED', activeWaypointIndex: null, completedWaypointIds: [], distanceToNext: 0,
  };

  const commonMapProps = {
    missionWaypoints, onMapClick: handleMapClick, roverPosition: uiRoverData.position,
    activeWaypointIndex: uiRoverData.activeWaypointIndex, heading: uiRoverData.heading,
    viewMode, isFullScreen, onNewMissionDrawn: handleNewMissionDrawn, isConnectedToRover,
    onUpdateWaypointPosition: handleUpdateWaypointPosition
  };
  const commonSidebarProps = {
    onMissionUpload: handleMissionUpload, onUploadInitiated: handleUploadInitiated, onClearMission: handleClearMission,
    roverData: uiRoverData, isConnected: isConnectedToRover, onChangeMode: handleChangeMode, onArmDisarm: handleArmDisarm,
    missionLogs
  };

  const renderMainContent = () => {
    switch (viewMode) {
      case 'planning':
        return (
          <main className="flex-1 flex p-4 gap-4 overflow-hidden">
            <div className="flex-1 flex flex-col gap-4">
              <MapView {...commonMapProps} />
              <div className="flex-[0_0_240px] overflow-hidden">
                <QGCWaypointTable 
                  waypoints={missionWaypoints} 
                  onDelete={handleDeleteWaypoint} 
                  onUpdate={handleUpdateWaypoint} 
                  activeWaypointIndex={uiRoverData.activeWaypointIndex}
                  selectedWaypointIds={selectedWaypointIds}
                  onWaypointSelectionChange={handleWaypointSelectionChange}
                />
              </div>
            </div>
            <aside className="w-1/4 max-w-xs grid grid-rows-2 gap-4">
              <PlanControls 
                  missionWaypoints={missionWaypoints}
                  onUpload={handleMissionUpload} 
                  onExport={handleExportMission} 
                  onUploadInitiated={handleUploadInitiated} 
              />
              <ServoControlPanel 
                  onApplyToWaypoints={handleApplyServoCommand} 
                  selectedWaypointIds={selectedWaypointIds}
                  onSelectAll={handleSelectAll}
                  areAllSelected={missionWaypoints.length > 0 && selectedWaypointIds.length === missionWaypoints.length}
              />
            </aside>
          </main>
        );
      case 'live': return <LiveReportView missionWaypoints={missionWaypoints} liveRoverData={uiRoverData} missionName={currentMissionFileName} isConnected={isConnectedToRover} />;
      case 'dashboard': default: return ( <main className="flex-1 flex p-4 gap-4 overflow-hidden"> <LeftSidebar {...commonSidebarProps} /> <div className="flex-1 flex flex-col gap-4"> <MapView {...commonMapProps} /> <div className="flex-[0_0_240px] overflow-hidden"> <MissionLogs logEntries={getActiveLogEntries()} waypoints={missionWaypoints} /> </div> </div> </main> );
    }
  };

  return (
    <>
      <div className={`text-white min-h-screen flex flex-col font-sans bg-slate-800 transition-all duration-300 ${commandError || connectionStatus === 'ERROR' ? 'blur-sm pointer-events-none' : ''}`}>
        <Header 
          viewMode={viewMode} setViewMode={setViewMode} isFullScreen={isFullScreen}
          onToggleFullScreen={handleToggleFullScreen} hasMission={missionWaypoints.length > 0}
          connectionStatus={connectionStatus} onToggleConnection={handleToggleConnection}
        />
        {renderMainContent()}
      </div>
      {connectionStatus === 'ERROR' && ( <ConnectionError onRetry={connect} onClose={disconnect} failedIp={"Jetson"} /> )}
      <CommandErrorModal isOpen={!!commandError} onClose={() => setCommandError(null)} errorInfo={commandError} />
    </>
  );
};

export default App;