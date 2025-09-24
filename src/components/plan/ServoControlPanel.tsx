import React, { useState } from 'react';
import { WrenchIcon } from '../icons/WrenchIcon';

type ServoControlPanelProps = {
  onApplyToWaypoints: (servoNo: number, pwm: number, action: string, selectedIds: 'all' | number[]) => void;
  selectedWaypointIds: number[];
  onSelectAll: () => void;
  areAllSelected: boolean;
};

const ServoControlPanel: React.FC<ServoControlPanelProps> = ({ onApplyToWaypoints, selectedWaypointIds, onSelectAll, areAllSelected }) => {
  const [servoNo, setServoNo] = useState<number>(1);
  const [pwm, setPwm] = useState<number>(1500);
  const [action, setAction] = useState<string>('WP Mark');

  const handleApply = (target: 'all' | 'selected') => {
    if (target === 'selected' && selectedWaypointIds.length === 0) {
      alert('Please select at least one waypoint from the table by clicking its checkbox.');
      return;
    }
    onApplyToWaypoints(servoNo, pwm, action, target === 'all' ? 'all' : selectedWaypointIds);
  };

  const handlePwmChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = parseInt(e.target.value, 10);
    if (isNaN(value)) value = 100;
    if (value < 100) value = 100;
    if (value > 2500) value = 2500;
    setPwm(value);
  };

  const handleServoNoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = parseInt(e.target.value, 10);
    if (isNaN(value)) value = 1;
    if (value < 1) value = 1;
    if (value > 99) value = 99;
    setServoNo(value);
  };

  return (
    <div className="bg-[#111827] h-full rounded-md p-3 flex flex-col gap-4 text-sm text-gray-300">
      <div className="flex items-center gap-3 border-b border-gray-700 pb-2">
        <WrenchIcon className="w-5 h-5 text-sky-400" />
        <h2 className="text-md font-bold text-white">Servo Control</h2>
      </div>

      <div className="flex flex-col gap-3">
        <div>
          <label htmlFor="servo-no" className="block text-xs font-medium text-gray-400 mb-1">Servo No.</label>
          <input
            id="servo-no"
            type="number"
            value={servoNo}
            onChange={handleServoNoChange}
            className="w-full bg-[#1F2937] border border-gray-600 rounded-md p-2 focus:outline-none focus:ring-1 focus:ring-sky-500"
            max="99"
          />
        </div>
        <div>
          <label htmlFor="pwm" className="block text-xs font-medium text-gray-400 mb-1">PWM (100-2500)</label>
          <input
            id="pwm"
            type="number"
            value={pwm}
            onChange={handlePwmChange}
            className="w-full bg-[#1F2937] border border-gray-600 rounded-md p-2 focus:outline-none focus:ring-1 focus:ring-sky-500"
            min="100"
            max="2500"
          />
        </div>
        <div>
          <label htmlFor="action" className="block text-xs font-medium text-gray-400 mb-1">Action</label>
          <select
            id="action"
            value={action}
            onChange={(e) => setAction(e.target.value)}
            className="w-full bg-[#1F2937] border border-gray-600 rounded-md p-2 appearance-none focus:outline-none focus:ring-1 focus:ring-sky-500"
          >
            <option>WP Mark</option>
            <option>Full Line</option>
            <option>Connecting Line</option>
          </select>
        </div>
      </div>

      <div className="mt-auto grid grid-cols-2 gap-2 pt-4">
        <button 
          onClick={() => handleApply('selected')}
          className="bg-sky-600 hover:bg-sky-700 py-2 rounded-md font-semibold disabled:bg-gray-600 disabled:cursor-not-allowed"
          disabled={selectedWaypointIds.length === 0}
        >
          Apply to Selected ({selectedWaypointIds.length})
        </button>
        <button 
          onClick={onSelectAll}
          className="bg-sky-800 hover:bg-sky-700 py-2 rounded-md font-semibold"
        >
          {areAllSelected ? 'Deselect All' : 'Select All'}
        </button>
      </div>
    </div>
  );
};

export default ServoControlPanel;