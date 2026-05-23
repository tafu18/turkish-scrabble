import React from 'react';
import { CellBonus, Tile } from '@game/types';

interface BoardCellProps {
  x: number;
  y: number;
  bonus: CellBonus;
  tile: Tile | null;
  tempTile: { tileId: string; char: string; score: number } | null;
  onDropTile: (x: number, y: number, tileId: string) => void;
  onRemoveTile: (tileId: string) => void;
  onClickCell?: (x: number, y: number) => void;
}

const BoardCellComponent: React.FC<BoardCellProps> = ({
  x,
  y,
  bonus,
  tile,
  tempTile,
  onDropTile,
  onRemoveTile,
  onClickCell,
}) => {
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const tileId = e.dataTransfer.getData('text/plain');
    if (tileId && !tile && !tempTile) {
      onDropTile(x, y, tileId);
    }
  };

  const getBonusStyle = () => {
    switch (bonus) {
      case CellBonus.TW:
        return 'bg-rose-500/10 border-rose-500/20 text-rose-300 shadow-inner font-black';
      case CellBonus.DW:
        return 'bg-amber-500/10 border-amber-500/20 text-amber-300 shadow-inner font-black';
      case CellBonus.TL:
        return 'bg-indigo-500/10 border-indigo-500/20 text-indigo-300 shadow-inner font-black';
      case CellBonus.DL:
        return 'bg-teal-500/10 border-teal-500/20 text-teal-300 shadow-inner font-black';
      default:
        return 'bg-slate-900/30 border-slate-800/40 hover:bg-slate-800/25';
    }
  };

  const getBonusLabel = () => {
    switch (bonus) {
      case CellBonus.TW:
        return '3K';
      case CellBonus.DW:
        return '2K';
      case CellBonus.TL:
        return '3H';
      case CellBonus.DL:
        return '2H';
      default:
        return '';
    }
  };

  // Render tile (either permanent or temporary placement)
  const activeTile = tile || tempTile;
  const isTemp = !!tempTile;

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClick={() => {
        if (!activeTile && onClickCell) {
          onClickCell(x, y);
        }
      }}
      className={`relative aspect-square flex items-center justify-center border rounded-lg transition-all duration-200 select-none cursor-pointer ${getBonusStyle()}`}
    >
      {activeTile ? (
        <div
          draggable={isTemp}
          onDragStart={(e) => {
            if (isTemp) {
              e.dataTransfer.setData('text/plain', tempTile?.tileId || tile?.id || '');
              // Delay slightly to allow drag image creation, then remove from grid
              setTimeout(() => {
                if (tempTile) onRemoveTile(tempTile.tileId);
              }, 0);
            }
          }}
          onClick={(e) => {
            e.stopPropagation(); // Avoid triggering cell click when clicking a tile
            if (isTemp && tempTile) {
              onRemoveTile(tempTile.tileId);
            }
          }}
          className={`absolute inset-0.5 flex flex-col items-center justify-center rounded-xl font-extrabold cursor-pointer transition-all duration-200 ${
            isTemp ? 'temp-tile' : 'ivory-tile'
          }`}
        >
          <span className="text-sm sm:text-base md:text-lg lg:text-xl font-extrabold leading-none mt-0.5">{activeTile.char}</span>
          <span className="absolute bottom-0.5 right-0.5 text-[7px] sm:text-[8px] md:text-[9px] lg:text-[10px] opacity-80 font-black">
            {activeTile.score}
          </span>
          {isTemp && (
            <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-emerald-400 ring-1 ring-white" />
          )}
        </div>
      ) : (
        <span className="text-[7px] sm:text-[8px] md:text-[9px] font-black uppercase tracking-wider opacity-75">
          {getBonusLabel()}
        </span>
      )}
    </div>
  );
};

// React.memo to prevent re-renders when other cells change
export const BoardCell = React.memo(BoardCellComponent, (prevProps, nextProps) => {
  return (
    prevProps.x === nextProps.x &&
    prevProps.y === nextProps.y &&
    prevProps.bonus === nextProps.bonus &&
    prevProps.tile?.id === nextProps.tile?.id &&
    prevProps.tempTile?.tileId === nextProps.tempTile?.tileId
  );
});

