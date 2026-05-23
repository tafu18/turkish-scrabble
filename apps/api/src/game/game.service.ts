import { Injectable } from '@nestjs/common';
import { Cell, CellBonus, GameState, Player, Tile } from '@game/types';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class GameService {
  private readonly TURKISH_TILES = [
    { char: 'A', score: 1, count: 12 }, { char: 'E', score: 1, count: 8 },
    { char: 'İ', score: 1, count: 7 },  { char: 'K', score: 1, count: 7 },
    { char: 'L', score: 1, count: 7 },  { char: 'R', score: 1, count: 6 },
    { char: 'N', score: 1, count: 5 },  { char: 'T', score: 1, count: 5 },
    { char: 'I', score: 1, count: 4 },  { char: 'M', score: 1, count: 4 },
    { char: 'O', score: 2, count: 3 },  { char: 'S', score: 2, count: 3 },
    { char: 'U', score: 2, count: 3 },  { char: 'B', score: 3, count: 2 },
    { char: 'C', score: 3, count: 2 },  { char: 'D', score: 3, count: 2 },
    { char: 'G', score: 3, count: 2 },  { char: 'H', score: 3, count: 2 },
    { char: 'Ş', score: 3, count: 2 },  { char: 'V', score: 3, count: 2 },
    { char: 'Y', score: 3, count: 2 },  { char: 'Ü', score: 3, count: 2 },
    { char: 'Ç', score: 4, count: 2 },  { char: 'Z', score: 4, count: 2 },
    { char: 'F', score: 7, count: 1 },  { char: 'Ö', score: 7, count: 1 },
    { char: 'P', score: 7, count: 1 },  { char: 'Ğ', score: 8, count: 1 },
    { char: 'J', score: 10, count: 1 }
  ];

  createInitialBoard(): Cell[][] {
    const board: Cell[][] = [];
    for (let y = 0; y < 15; y++) {
      const row: Cell[] = [];
      for (let x = 0; x < 15; x++) {
        row.push({
          x,
          y,
          bonus: this.getBonusForCoordinate(x, y),
          tile: null,
        });
      }
      board.push(row);
    }
    return board;
  }

  private getBonusForCoordinate(x: number, y: number): CellBonus {
    // TW: Triple Word
    const tw = [[0,0], [0,7], [0,14], [7,0], [7,14], [14,0], [14,7], [14,14]];
    if (tw.some(coord => coord[0] === x && coord[1] === y)) return CellBonus.TW;

    // DW: Double Word
    const dw = [
      [1,1], [2,2], [3,3], [4,4], [10,10], [11,11], [12,12], [13,13],
      [1,13], [2,12], [3,11], [4,10], [10,4], [11,3], [12,2], [13,1],
      [7,7]
    ];
    if (dw.some(coord => coord[0] === x && coord[1] === y)) return CellBonus.DW;

    // TL: Triple Letter
    const tl = [
      [1,5], [1,9], [5,1], [5,5], [5,9], [5,13],
      [9,1], [9,5], [9,9], [9,13], [13,5], [13,9]
    ];
    if (tl.some(coord => coord[0] === x && coord[1] === y)) return CellBonus.TL;

    // DL: Double Letter
    const dl = [
      [0,3], [0,11], [2,6], [2,8], [3,0], [3,7], [3,14],
      [6,2], [6,6], [6,8], [6,12], [7,3], [7,11],
      [8,2], [8,6], [8,8], [8,12], [11,0], [11,7], [11,14],
      [12,6], [12,8], [14,3], [14,11]
    ];
    if (dl.some(coord => coord[0] === x && coord[1] === y)) return CellBonus.DL;

    return CellBonus.NORMAL;
  }

  createLetterBag(): Tile[] {
    const bag: Tile[] = [];
    let idCounter = 1;
    for (const item of this.TURKISH_TILES) {
      for (let i = 0; i < item.count; i++) {
        bag.push({
          id: `tile-${idCounter++}`,
          char: item.char,
          score: item.score,
        });
      }
    }
    // Shuffle the bag
    return bag.sort(() => Math.random() - 0.5);
  }

  drawTiles(bag: Tile[], count: number): { drawn: Tile[]; remaining: Tile[] } {
    const drawn = bag.slice(0, count);
    const remaining = bag.slice(count);
    return { drawn, remaining };
  }

  private readonly dictionaryCache = new Map<string, Set<string>>();

  private async getDictionaryForLetter(letter: string): Promise<Set<string>> {
    const char = letter.toLocaleLowerCase('tr-TR');
    if (this.dictionaryCache.has(char)) {
      return this.dictionaryCache.get(char)!;
    }

    const wordSet = new Set<string>();
    const filePath = path.join(__dirname, 'dictionary-data', `${char}.list`);

    try {
      if (fs.existsSync(filePath)) {
        const fileContent = await fs.promises.readFile(filePath, 'utf-8');
        const lines = fileContent.split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim().toLocaleLowerCase('tr-TR');
          // Filter out: single letters (length < 2) and entries containing slashes, dots, spaces, or non-alphabetics
          if (trimmed && trimmed.length >= 2 && /^[a-zçğıöşü]+$/.test(trimmed)) {
            wordSet.add(trimmed);
          }
        }
      } else {
        console.warn(`[Dictionary] Word list file not found: ${filePath}`);
      }
    } catch (error) {
      console.error(`[Dictionary] Error loading dictionary file for letter ${char}:`, error);
    }

    this.dictionaryCache.set(char, wordSet);
    return wordSet;
  }

  // TDK dictionary check using offline local word lists
  async verifyWordWithTDK(word: string): Promise<boolean> {
    try {
      const sanitized = word.trim().toLocaleLowerCase('tr-TR');
      if (!sanitized) return false;

      const firstChar = sanitized.charAt(0);
      const wordSet = await this.getDictionaryForLetter(firstChar);
      const exists = wordSet.has(sanitized);
      
      console.log(`[Dictionary] Local TDK verification: "${word}" -> "${sanitized}" (Exists: ${exists})`);
      return exists;
    } catch (error) {
      console.error('Local TDK verification error:', error);
      return false;
    }
  }

  // Simple validation to ensure tiles are in a straight line, connected, etc.
  validateMoveAndCalculateScore(
    board: Cell[][],
    placements: { x: number; y: number; tile: Tile }[]
  ): { isValid: boolean; score: number; word: string; error?: string } {
    if (placements.length === 0) {
      return { isValid: false, score: 0, word: '', error: 'Hiçbir harf yerleştirilmedi.' };
    }

    // 1. Check if all placements are on empty cells
    for (const p of placements) {
      if (board[p.y][p.x].tile !== null) {
        return { isValid: false, score: 0, word: '', error: 'Seçilen hücre zaten dolu.' };
      }
    }

    // 2. Grid alignments: either same row (y) or same col (x)
    const allSameRow = placements.every(p => p.y === placements[0].y);
    const allSameCol = placements.every(p => p.x === placements[0].x);

    if (!allSameRow && !allSameCol) {
      return { isValid: false, score: 0, word: '', error: 'Harfler tek bir satır ya da sütunda olmalıdır.' };
    }

    // Sort placements based on direction
    const sorted = [...placements];
    if (allSameRow) {
      sorted.sort((a, b) => a.x - b.x);
    } else {
      sorted.sort((a, b) => a.y - b.y);
    }

    // 3. Central cell rule (for the very first move)
    const isFirstMove = board.every(row => row.every(cell => cell.tile === null));
    if (isFirstMove) {
      const touchesCenter = placements.some(p => p.x === 7 && p.y === 7);
      if (!touchesCenter) {
        return { isValid: false, score: 0, word: '', error: 'İlk kelime merkez hücreden (7,7) geçmelidir.' };
      }
    } else {
      // Must connect to an existing tile
      let touchesExisting = false;
      for (const p of placements) {
        const neighbors = [
          { x: p.x - 1, y: p.y },
          { x: p.x + 1, y: p.y },
          { x: p.x, y: p.y - 1 },
          { x: p.x, y: p.y + 1 },
        ];
        for (const n of neighbors) {
          if (n.x >= 0 && n.x < 15 && n.y >= 0 && n.y < 15) {
            if (board[n.y][n.x].tile !== null) {
              touchesExisting = true;
              break;
            }
          }
        }
        if (touchesExisting) break;
      }

      if (!touchesExisting) {
        return { isValid: false, score: 0, word: '', error: 'Yeni yerleştirilen harfler mevcut harflere dokunmalıdır.' };
      }
    }

    // 4. Construct the formed word (incorporating existing letters on the path)
    const isHorizontal = allSameRow;
    const fixedIndex = isHorizontal ? placements[0].y : placements[0].x;
    let minIndex = isHorizontal ? sorted[0].x : sorted[0].y;
    let maxIndex = isHorizontal ? sorted[sorted.length - 1].x : sorted[sorted.length - 1].y;

    // Expand search boundaries to catch surrounding letters
    if (isHorizontal) {
      while (minIndex > 0 && board[fixedIndex][minIndex - 1].tile !== null) {
        minIndex--;
      }
      while (maxIndex < 14 && board[fixedIndex][maxIndex + 1].tile !== null) {
        maxIndex++;
      }
    } else {
      while (minIndex > 0 && board[minIndex - 1][fixedIndex].tile !== null) {
        minIndex--;
      }
      while (maxIndex < 14 && board[maxIndex + 1][fixedIndex].tile !== null) {
        maxIndex++;
      }
    }

    // Check gaps on the placement path
    const wordTiles: { char: string; score: number; cellBonus: CellBonus; isNew: boolean }[] = [];
    let formedWord = '';

    for (let i = minIndex; i <= maxIndex; i++) {
      const x = isHorizontal ? i : fixedIndex;
      const y = isHorizontal ? fixedIndex : i;

      const placement = placements.find(p => p.x === x && p.y === y);
      const existingTile = board[y][x].tile;

      if (placement) {
        wordTiles.push({
          char: placement.tile.char,
          score: placement.tile.score,
          cellBonus: board[y][x].bonus,
          isNew: true,
        });
        formedWord += placement.tile.char;
      } else if (existingTile) {
        wordTiles.push({
          char: existingTile.char,
          score: existingTile.score,
          cellBonus: CellBonus.NORMAL, // Existing tiles do not trigger bonuses again
          isNew: false,
        });
        formedWord += existingTile.char;
      } else {
        return { isValid: false, score: 0, word: '', error: 'Harfler arasında boşluk olamaz.' };
      }
    }

    // 5. Calculate Score
    let wordScore = 0;
    let wordMultiplier = 1;

    for (const t of wordTiles) {
      let letterScore = t.score;
      if (t.isNew) {
        if (t.cellBonus === CellBonus.DL) letterScore *= 2;
        if (t.cellBonus === CellBonus.TL) letterScore *= 3;
        if (t.cellBonus === CellBonus.DW) wordMultiplier *= 2;
        if (t.cellBonus === CellBonus.TW) wordMultiplier *= 3;
      }
      wordScore += letterScore;
    }

    let finalScore = wordScore * wordMultiplier;

    // Bingo rule: If a player uses all 7 tiles in a single turn, they score a premium of 50 points
    if (placements.length === 7) {
      finalScore += 50;
      console.log(`[Bingo] +50 points premium applied (7 tiles placed).`);
    }

    return {
      isValid: true,
      score: finalScore,
      word: formedWord,
    };
  }

  // Calculate total score of remaining tiles in player's rack (used for end-game scoring)
  calculateRackScore(rack: Tile[]): number {
    return rack.reduce((sum, tile) => sum + tile.score, 0);
  }

  // Scrabble Bot AI placement engine
  async makeBotMove(
    state: GameState,
    botPlayer: Player
  ): Promise<{ placements: { x: number; y: number; tile: Tile }[]; word: string; score: number } | null> {
    const rack = botPlayer.rack;
    if (rack.length === 0) return null;

    const board = state.board;
    const isFirstMove = board.every(row => row.every(cell => cell.tile === null));
    const possibleMoves: { placements: { x: number; y: number; tile: Tile }[]; word: string; score: number }[] = [];

    const canFormWord = (word: string, availableLetters: string[]): boolean => {
      const availableCopy = [...availableLetters];
      for (const char of word) {
        const idx = availableCopy.indexOf(char);
        if (idx === -1) return false;
        availableCopy.splice(idx, 1);
      }
      return true;
    };

    if (isFirstMove) {
      const rackChars = rack.map(t => t.char.toLocaleLowerCase('tr-TR'));
      const uniqueRackChars = Array.from(new Set(rackChars));

      for (const char of uniqueRackChars) {
        const wordSet = await this.getDictionaryForLetter(char);
        for (const dictWord of wordSet) {
          const dictWordUpper = dictWord.toUpperCase();
          if (dictWord.length < 2 || dictWord.length > 7) continue;

          if (canFormWord(dictWordUpper, rack.map(t => t.char))) {
            const len = dictWord.length;
            for (let startX = 7 - len + 1; startX <= 7; startX++) {
              if (startX < 0 || startX + len - 1 >= 15) continue;

              const placements: { x: number; y: number; tile: Tile }[] = [];
              const rackCopy = [...rack];
              let possible = true;

              for (let i = 0; i < len; i++) {
                const charToPlace = dictWordUpper.charAt(i);
                const tileIndex = rackCopy.findIndex(t => t.char === charToPlace);
                if (tileIndex === -1) {
                  possible = false;
                  break;
                }
                placements.push({
                  x: startX + i,
                  y: 7,
                  tile: rackCopy[tileIndex],
                });
                rackCopy.splice(tileIndex, 1);
              }

              if (possible) {
                const validation = this.validateMoveAndCalculateScore(board, placements);
                if (validation.isValid) {
                  possibleMoves.push({
                    placements,
                    word: dictWordUpper,
                    score: validation.score,
                  });
                  if (possibleMoves.length >= 5) break;
                }
              }
            }
          }
          if (possibleMoves.length >= 5) break;
        }
        if (possibleMoves.length >= 5) break;
      }
    } else {
      const anchors: { x: number; y: number; char: string; tile: Tile }[] = [];
      for (let y = 0; y < 15; y++) {
        for (let x = 0; x < 15; x++) {
          const tile = board[y][x].tile;
          if (tile !== null) {
            anchors.push({ x, y, char: tile.char, tile });
          }
        }
      }

      anchors.sort(() => Math.random() - 0.5);

      for (const anchor of anchors) {
        const availableChars = [...rack.map(t => t.char), anchor.char];
        const searchLetters = Array.from(new Set(availableChars.map(c => c.toLocaleLowerCase('tr-TR'))));

        for (const char of searchLetters) {
          const wordSet = await this.getDictionaryForLetter(char);
          for (const dictWord of wordSet) {
            const dictWordUpper = dictWord.toUpperCase();
            if (dictWord.length < 2 || dictWord.length > 8) continue;
            if (!dictWordUpper.includes(anchor.char)) continue;

            if (canFormWord(dictWordUpper, availableChars)) {
              const len = dictWord.length;
              const anchorIndices: number[] = [];
              for (let i = 0; i < len; i++) {
                if (dictWordUpper.charAt(i) === anchor.char) {
                  anchorIndices.push(i);
                }
              }

              for (const idx of anchorIndices) {
                // Try Horizontal placement
                const startX = anchor.x - idx;
                if (startX >= 0 && startX + len - 1 < 15) {
                  const placements: { x: number; y: number; tile: Tile }[] = [];
                  const rackCopy = [...rack];
                  let possible = true;

                  for (let i = 0; i < len; i++) {
                    const x = startX + i;
                    const charToPlace = dictWordUpper.charAt(i);

                    if (x === anchor.x) {
                      if (board[anchor.y][x].tile?.char !== charToPlace) {
                        possible = false;
                        break;
                      }
                    } else {
                      if (board[anchor.y][x].tile !== null) {
                        possible = false;
                        break;
                      }
                      const tileIndex = rackCopy.findIndex(t => t.char === charToPlace);
                      if (tileIndex === -1) {
                        possible = false;
                        break;
                      }
                      placements.push({
                        x,
                        y: anchor.y,
                        tile: rackCopy[tileIndex],
                      });
                      rackCopy.splice(tileIndex, 1);
                    }
                  }

                  if (possible && placements.length > 0) {
                    const validation = this.validateMoveAndCalculateScore(board, placements);
                    if (validation.isValid) {
                      possibleMoves.push({
                        placements,
                        word: dictWordUpper,
                        score: validation.score,
                      });
                      if (possibleMoves.length >= 10) break;
                    }
                  }
                }

                // Try Vertical placement
                const startY = anchor.y - idx;
                if (startY >= 0 && startY + len - 1 < 15) {
                  const placements: { x: number; y: number; tile: Tile }[] = [];
                  const rackCopy = [...rack];
                  let possible = true;

                  for (let i = 0; i < len; i++) {
                    const y = startY + i;
                    const charToPlace = dictWordUpper.charAt(i);

                    if (y === anchor.y) {
                      if (board[y][anchor.x].tile?.char !== charToPlace) {
                        possible = false;
                        break;
                      }
                    } else {
                      if (board[y][anchor.x].tile !== null) {
                        possible = false;
                        break;
                      }
                      const tileIndex = rackCopy.findIndex(t => t.char === charToPlace);
                      if (tileIndex === -1) {
                        possible = false;
                        break;
                      }
                      placements.push({
                        x: anchor.x,
                        y,
                        tile: rackCopy[tileIndex],
                      });
                      rackCopy.splice(tileIndex, 1);
                    }
                  }

                  if (possible && placements.length > 0) {
                    const validation = this.validateMoveAndCalculateScore(board, placements);
                    if (validation.isValid) {
                      possibleMoves.push({
                        placements,
                        word: dictWordUpper,
                        score: validation.score,
                      });
                      if (possibleMoves.length >= 10) break;
                    }
                  }
                }
              }
            }
            if (possibleMoves.length >= 10) break;
          }
          if (possibleMoves.length >= 10) break;
        }
        if (possibleMoves.length >= 10) break;
      }
    }

    if (possibleMoves.length === 0) return null;

    possibleMoves.sort((a, b) => b.score - a.score);
    return possibleMoves[0];
  }
}

