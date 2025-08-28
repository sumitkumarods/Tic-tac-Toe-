// Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyDzUzMBfoKr96tDse8fkESYSCO_lWhIRaU",
  authDomain: "tic-tac-toe-f5ec2.firebaseapp.com",
  databaseURL: "https://tic-tac-toe-f5ec2-default-rtdb.firebaseio.com",
  projectId: "tic-tac-toe-f5ec2",
  storageBucket: "tic-tac-toe-f5ec2.firebasestorage.app",
  messagingSenderId: "764665445970",
  appId: "1:764665445970:web:91f28dafc3f9611a4ae98b",
  measurementId: "G-0QQ16Z6NBW"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const database = firebase.database();

// Game state variables
let currentPlayer = 'X';
let gameBoard = ['', '', '', '', '', '', '', '', ''];
let gameActive = true;
let scores = { X: 0, O: 0 };
let gameMode = 'twoPlayer'; // 'twoPlayer', 'aiPlayer', or 'online'
let aiDifficulty = 5; // 1-10 scale
let moveHistory = [];
let onlineGameRef = null;
let onlinePlayerRole = null;
let onlineGameId = null;
let playerName = "Player " + Math.floor(Math.random() * 1000);

// DOM elements
const statusDisplay = document.getElementById('status');
const cells = document.querySelectorAll('.cell');
const restartButton = document.getElementById('restart');
const newGameButton = document.getElementById('newGame');
const undoButton = document.getElementById('undo');
const scoreXDisplay = document.getElementById('scoreX');
const scoreODisplay = document.getElementById('scoreO');
const twoPlayerBtn = document.getElementById('twoPlayerBtn');
const aiPlayerBtn = document.getElementById('aiPlayerBtn');
const onlinePlayerBtn = document.getElementById('onlinePlayerBtn');
const difficultyContainer = document.getElementById('difficultyContainer');
const difficultySlider = document.getElementById('difficulty');
const difficultyValue = document.getElementById('difficultyValue');
const themeButtons = document.querySelectorAll('.theme-btn');
const createGameBtn = document.getElementById('createGameBtn');
const joinGameBtn = document.getElementById('joinGameBtn');
const gameIdInput = document.getElementById('gameIdInput');
const shareLink = document.getElementById('shareLink');
const gameLink = document.getElementById('gameLink');
const leaveGameBtn = document.getElementById('leaveGameBtn');
const onlineControls = document.getElementById('onlineControls');
const chatSection = document.getElementById('chatSection');
const chatMessages = document.getElementById('chatMessages');
const chatInput = document.getElementById('chatInput');
const sendMessageBtn = document.getElementById('sendMessageBtn');

// Winning conditions
const winningConditions = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
    [0, 4, 8], [2, 4, 6]             // diagonals
];

// Theme selection
themeButtons.forEach(button => {
    button.addEventListener('click', () => {
        const theme = button.dataset.theme;
        document.body.className = theme + '-theme';
        
        // Update active button
        themeButtons.forEach(btn => btn.classList.remove('active'));
        button.classList.add('active');
    });
});

// Set gradient as default active theme button
document.querySelector('.theme-btn[data-theme="gradient"]').classList.add('active');

// Game mode selection
twoPlayerBtn.addEventListener('click', () => {
    setGameMode('twoPlayer');
});

aiPlayerBtn.addEventListener('click', () => {
    setGameMode('aiPlayer');
});

onlinePlayerBtn.addEventListener('click', () => {
    setGameMode('online');
});

function setGameMode(mode) {
    gameMode = mode;
    twoPlayerBtn.classList.toggle('active', mode === 'twoPlayer');
    aiPlayerBtn.classList.toggle('active', mode === 'aiPlayer');
    onlinePlayerBtn.classList.toggle('active', mode === 'online');
    difficultyContainer.classList.toggle('active', mode === 'aiPlayer');
    onlineControls.classList.toggle('active', mode === 'online');
    
    // Enable/disable chat
    chatInput.disabled = mode !== 'online';
    sendMessageBtn.disabled = mode !== 'online';
    
    // Reset game when changing mode
    resetGame();
    
    // If leaving online mode, disconnect from Firebase
    if (mode !== 'online' && onlineGameRef) {
        leaveOnlineGame();
    }
}

// AI difficulty slider
difficultySlider.addEventListener('input', () => {
    aiDifficulty = parseInt(difficultySlider.value);
    difficultyValue.textContent = aiDifficulty;
});

// Online game functionality
createGameBtn.addEventListener('click', createOnlineGame);
joinGameBtn.addEventListener('click', joinOnlineGame);
leaveGameBtn.addEventListener('click', leaveOnlineGame);

// Chat functionality
sendMessageBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter' && !sendMessageBtn.disabled) {
        sendMessage();
    }
});

// Generate a random game ID
function generateGameId() {
    return Math.random().toString(36).substring(2, 8).toUpperCase();
}

// Create a new online game
function createOnlineGame() {
    onlineGameId = generateGameId();
    onlinePlayerRole = 'X';
    
    // Create game in Firebase
    onlineGameRef = database.ref('games/' + onlineGameId);
    
    // Set initial game state
    onlineGameRef.set({
        board: ['', '', '', '', '', '', '', '', ''],
        currentPlayer: 'X',
        playerX: playerName,
        playerO: null,
        status: 'waiting',
        winner: null
    });
    
    // Listen for changes
    onlineGameRef.on('value', (snapshot) => {
        const gameData = snapshot.val();
        if (!gameData) return;
        
        updateOnlineGameState(gameData);
    });
    
    // Create chat node
    const chatRef = database.ref('chats/' + onlineGameId);
    chatRef.push({
        sender: 'System',
        message: `${playerName} created the game`,
        timestamp: Date.now()
    });
    
    // Listen for chat messages
    chatRef.on('child_added', (snapshot) => {
        const message = snapshot.val();
        displayMessage(message.sender, message.message, message.sender === playerName ? 'player1' : 
                      (message.sender === 'System' ? 'system' : 'player2'));
    });
    
    // Show share link
    const gameUrl = window.location.href.split('?')[0] + '?game=' + onlineGameId;
    gameLink.textContent = gameUrl;
    shareLink.style.display = 'block';
    leaveGameBtn.style.display = 'block';
    
    // Update status
    statusDisplay.textContent = "Waiting for opponent...";
    statusDisplay.classList.add('online-waiting');
}

// Join an existing online game
function joinOnlineGame() {
    const gameId = gameIdInput.value.trim();
    if (!gameId) return;
    
    onlineGameId = gameId;
    onlinePlayerRole = 'O';
    
    // Connect to game in Firebase
    onlineGameRef = database.ref('games/' + onlineGameId);
    
    // Check if game exists
    onlineGameRef.once('value').then((snapshot) => {
        const gameData = snapshot.val();
        if (!gameData) {
            alert('Game not found!');
            return;
        }
        
        if (gameData.status === 'in-progress' || gameData.status === 'ended') {
            alert('Game is already in progress or finished!');
            return;
        }
        
        if (gameData.playerO) {
            alert('Game is already full!');
            return;
        }
        
        // Join the game
        onlineGameRef.update({
            playerO: playerName,
            status: 'in-progress'
        });
        
        // Listen for changes
        onlineGameRef.on('value', (snapshot) => {
            const gameData = snapshot.val();
            if (!gameData) return;
            
            updateOnlineGameState(gameData);
        });
        
        // Create chat node
        const chatRef = database.ref('chats/' + onlineGameId);
        chatRef.push({
            sender: 'System',
            message: `${playerName} joined the game`,
            timestamp: Date.now()
        });
           // Listen for chat messages
        chatRef.on('child_added', (snapshot) => {
            const message = snapshot.val();
            displayMessage(message.sender, message.message, message.sender === playerName ? 'player2' : 
                          (message.sender === 'System' ? 'system' : 'player1'));
        });
        
        leaveGameBtn.style.display = 'block';
        shareLink.style.display = 'none';
    });
}

// Update game state from Firebase
function updateOnlineGameState(gameData) {
    gameBoard = [...gameData.board];
    currentPlayer = gameData.currentPlayer;
    
    // Update board display
    resetBoardDisplay();
    
    // Check game status
    if (gameData.status === 'ended') {
        gameActive = false;
        if (gameData.winner) {
            statusDisplay.textContent = `Player ${gameData.winner} wins!`;
            statusDisplay.classList.add('win');
            showWinBanner(`Player ${gameData.winner} Wins!`);
        } else {
            statusDisplay.textContent = "Game ended in a draw!";
            statusDisplay.classList.add('draw');
            showDrawBanner("Draw!");
        }
    } else {
        gameActive = gameData.status === 'in-progress';
        
        if (gameData.status === 'waiting') {
            statusDisplay.textContent = "Waiting for opponent...";
            statusDisplay.classList.add('online-waiting');
        } else {
            statusDisplay.classList.remove('online-waiting', 'win', 'draw');
            
            if (currentPlayer === onlinePlayerRole) {
                statusDisplay.textContent = "Your turn!";
            } else {
                statusDisplay.textContent = "Opponent's turn";
            }
        }
    }
    
    // Remove any existing win lines
    const winLines = document.querySelectorAll('.win-line');
    winLines.forEach(line => line.remove());
    
    // Check for win and draw
    if (gameActive) {
        checkWin();
    }
}

// Leave the online game
function leaveOnlineGame() {
    if (onlineGameRef) {
        // Send leave message to chat
        const chatRef = database.ref('chats/' + onlineGameId);
        chatRef.push({
            sender: 'System',
            message: `${playerName} left the game`,
            timestamp: Date.now()
        });
        
        onlineGameRef.off(); // Stop listening
        
        // If player leaves, end the game
        if (onlinePlayerRole === 'X') {
            onlineGameRef.update({
                status: 'ended',
                winner: 'O'
            });
        } else if (onlinePlayerRole === 'O') {
            onlineGameRef.update({
                status: 'ended',
                winner: 'X'
            });
        }
        
        // Remove game after a delay
        setTimeout(() => {
            onlineGameRef.remove();
            database.ref('chats/' + onlineGameId).remove();
        }, 5000);
        
        onlineGameRef = null;
    }
    
    // Reset UI
    shareLink.style.display = 'none';
    leaveGameBtn.style.display = 'none';
    gameIdInput.value = '';
    
    // Clear chat
    chatMessages.innerHTML = '<div class="message system">Welcome to Tic Tac Toe! Start chatting when you\'re in an online game.</div>';
    
    // Reset to two-player mode
    setGameMode('twoPlayer');
}

// Send chat message
function sendMessage() {
    const message = chatInput.value.trim();
    if (!message || !onlineGameRef) return;
    
    // Send message to Firebase
    const chatRef = database.ref('chats/' + onlineGameId);
    chatRef.push({
        sender: playerName,
        message: message,
        timestamp: Date.now()
    });
    
    // Clear input
    chatInput.value = '';
}

// Display chat message
function displayMessage(sender, message, playerType) {
    const messageElement = document.createElement('div');
    messageElement.className = `message ${playerType}`;
    messageElement.innerHTML = `<strong>${sender}:</strong> ${message}`;
    chatMessages.appendChild(messageElement);
    
    // Auto-scroll to bottom
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Show win banner animation
function showWinBanner(text) {
    const existingBanner = document.querySelector('.result-banner');
    if (existingBanner) existingBanner.remove();
    
    const banner = document.createElement('div');
    banner.className = 'result-banner win-banner';
    banner.textContent = text;
    document.body.appendChild(banner);
    
    // Remove banner after animation
    setTimeout(() => {
        banner.style.opacity = '0';
        setTimeout(() => banner.remove(), 1000);
    }, 3000);
}

// Show draw banner animation
function showDrawBanner(text) {
    const existingBanner = document.querySelector('.result-banner');
    if (existingBanner) existingBanner.remove();
    
    const banner = document.createElement('div');
    banner.className = 'result-banner draw-banner';
    banner.textContent = text;
    document.body.appendChild(banner);
    
    // Remove banner after animation
    setTimeout(() => {
        banner.style.opacity = '0';
        setTimeout(() => banner.remove(), 1000);
    }, 3000);
}

// Function to handle player moves
function handleCellClick(event) {
    if (gameMode === 'online' && currentPlayer !== onlinePlayerRole) {
        return;
    }
    
    const cell = event.target;
    const cellIndex = parseInt(cell.getAttribute('data-index'));
    
    // Check if cell is already taken or game is inactive
    if (gameBoard[cellIndex] !== '' || !gameActive) {
        return;
    }
    
    // For online games, update Firebase
    if (gameMode === 'online') {
        if (!onlineGameRef || currentPlayer !== onlinePlayerRole) return;
        
        // Update local state temporarily for responsiveness
        gameBoard[cellIndex] = currentPlayer;
        cell.classList.add(currentPlayer.toLowerCase());
        
        // Update Firebase
        onlineGameRef.transaction((gameData) => {
            if (!gameData) return;
            
            // Update board
            gameData.board[cellIndex] = currentPlayer;
            
            // Check for win or draw
            const winner = checkWinner(gameData.board);
            if (winner) {
                gameData.status = 'ended';
                gameData.winner = winner === 'draw' ? null : winner;
            } else {
                // Switch player
                gameData.currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
            }
            
            return gameData;
        });
        
        return;
    }
    
    // For local and AI games
    // Store move in history
    moveHistory.push({
        index: cellIndex,
        player: currentPlayer,
        board: [...gameBoard]
    });
    
    // Update game state
    makeMove(cellIndex);
    
    // Check if it's AI's turn in single player mode
    if (gameActive && gameMode === 'aiPlayer' && currentPlayer === 'O') {
        setTimeout(() => {
            makeAiMove();
        }, 500); // Add slight delay for better UX
    }
}

function makeMove(cellIndex) {
    gameBoard[cellIndex] = currentPlayer;
    cells[cellIndex].classList.add(currentPlayer.toLowerCase());
    
    // Check for win or draw
    if (checkWin()) {
        endGame(false);
        showWinBanner(`Player ${currentPlayer} Wins!`);
    } else if (isDraw()) {
        endGame(true);
        showDrawBanner("Draw!");
    } else {
        // Switch player
        currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
        updateStatus();
    }
}

// Undo functionality
undoButton.addEventListener('click', () => {
    if (gameMode === 'online') {
        alert("Undo is not available in online mode");
        return;
    }
    
    if (moveHistory.length === 0) return;
    
    // In AI mode, we might need to undo two moves (player + AI)
    const movesToUndo = (gameMode === 'aiPlayer' && moveHistory.length >= 2) ? 2 : 1;
    
    for (let i = 0; i < movesToUndo; i++) {
        if (moveHistory.length === 0) break;
        
        const lastMove = moveHistory.pop();
        gameBoard = [...lastMove.board];
        currentPlayer = lastMove.player;
        
        // Reset board display
        resetBoardDisplay();
        
        // Remove win line if exists
        const winLines = document.querySelectorAll('.win-line');
        winLines.forEach(line => line.remove());
    }
    
    gameActive = true;
    statusDisplay.classList.remove('win', 'draw', 'ai-turn');
    updateStatus();
});

function resetBoardDisplay() {
    cells.forEach((cell, index) => {
        cell.classList.remove('x', 'o', 'win');
        if (gameBoard[index] !== '') {
            cell.classList.add(gameBoard[index].toLowerCase());
        }
    });
}

// Check for win
function checkWin(board = gameBoard) {
    return winningConditions.some(condition => {
        const [a, b, c] = condition;
        
        // Check if all three cells in a condition are filled by the same player
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            // Highlight winning cells
            condition.forEach(index => {
                cells[index].classList.add('win');
            });
            
            // Draw winning line
            drawWinningLine(condition);
            
            return true;
        }
        return false;
    });
}

// Helper function to check for winner on a board
function checkWinner(board) {
    for (const condition of winningConditions) {
        const [a, b, c] = condition;
        if (board[a] && board[a] === board[b] && board[a] === board[c]) {
            return board[a]; // Return the winner
        }
    }
    
    // Check for draw
    if (board.every(cell => cell !== '')) {
        return 'draw';
    }
    
    return null; // No winner yet
}

// Draw winning line
function drawWinningLine(winningCombo) {
    const boardRect = document.getElementById('board').getBoundingClientRect();
    const firstCell = cells[winningCombo[0]].getBoundingClientRect();
    const lastCell = cells[winningCombo[2]].getBoundingClientRect();
    
    // Calculate line position and dimensions
    let lineTop, lineLeft, lineWidth, lineAngle;
    
    // Horizontal lines
    if (winningCombo[0] === 0 || winningCombo[0] === 3 || winningCombo[0] === 6) {
        lineTop = firstCell.top + firstCell.height/2 - boardRect.top;
        lineLeft = firstCell.left - boardRect.left;
        lineWidth = lastCell.right - firstCell.left;
        lineAngle = 0;
    }
     // Vertical lines
    else if (winningCombo[0] === 0 || winningCombo[0] === 1 || winningCombo[0] === 2) {
        lineTop = firstCell.top - boardRect.top;
        lineLeft = firstCell.left + firstCell.width/2 - boardRect.left;
        lineWidth = lastCell.bottom - firstCell.top;
        lineAngle = 90;
    }
    // Diagonal from top-left to bottom-right
    else if (winningCombo[0] === 0) {
        lineTop = firstCell.top - boardRect.top;
        lineLeft = firstCell.left - boardRect.left;
        lineWidth = Math.sqrt(Math.pow(lastCell.right - firstCell.left, 2) + 
                              Math.pow(lastCell.bottom - firstCell.top, 2));
        lineAngle = Math.atan2(lastCell.bottom - firstCell.top, lastCell.right - firstCell.left) * 180 / Math.PI;
    }
    // Diagonal from top-right to bottom-left
    else {
        lineTop = firstCell.top - boardRect.top;
        lineLeft = firstCell.right - boardRect.left;
        lineWidth = Math.sqrt(Math.pow(firstCell.right - lastCell.left, 2) + 
                             Math.pow(lastCell.bottom - firstCell.top, 2));
        lineAngle = Math.atan2(lastCell.bottom - firstCell.top, lastCell.left - firstCell.right) * 180 / Math.PI;
    }
    
    // Create and style the line
    const line = document.createElement('div');
    line.className = 'win-line';
    line.style.top = `${lineTop}px`;
    line.style.left = `${lineLeft}px`;
    line.style.setProperty('--line-width', `${lineWidth}px`);
    line.style.transform = `rotate(${lineAngle}deg)`;
    
    // Add line to the board
    document.getElementById('board').appendChild(line);
}

// Check for draw
function isDraw() {
    return gameBoard.every(cell => cell !== '');
}

// End the game
function endGame(isDraw) {
    gameActive = false;
    
    if (isDraw) {
        statusDisplay.textContent = "Game ended in a draw!";
        statusDisplay.classList.add('draw');
    } else {
        statusDisplay.textContent = `Player ${currentPlayer} wins!`;
        statusDisplay.classList.add('win');
        
        // Update score
        scores[currentPlayer]++;
        updateScoreDisplay();
    }
}

// Update status display
function updateStatus() {
    if (gameMode === 'aiPlayer' && currentPlayer === 'O') {
        statusDisplay.textContent = "AI is thinking...";
        statusDisplay.classList.add('ai-turn');
    } else {
        statusDisplay.textContent = `Player ${currentPlayer}'s Turn`;
        statusDisplay.classList.remove('ai-turn', 'win', 'draw');
    }
}

// Update score display
function updateScoreDisplay() {
    scoreXDisplay.textContent = scores.X;
    scoreODisplay.textContent = scores.O;
}

// Reset game board
function resetGame() {
    gameBoard = ['', '', '', '', '', '', '', '', ''];
    gameActive = true;
    currentPlayer = 'X';
    moveHistory = [];
    updateStatus();
    statusDisplay.classList.remove('win', 'draw', 'ai-turn', 'online-waiting');
    
    // Reset cells
    cells.forEach(cell => {
        cell.classList.remove('x', 'o', 'win');
    });
    
    // Remove any existing win lines
    const winLines = document.querySelectorAll('.win-line');
    winLines.forEach(line => line.remove());
    
    // Remove any existing banners
    const banners = document.querySelectorAll('.result-banner');
    banners.forEach(banner => banner.remove());
}

// Reset everything (including scores)
function resetEverything() {
    scores = { X: 0, O: 0 };
    updateScoreDisplay();
    resetGame();
}

// AI Move Logic
function makeAiMove() {
    if (!gameActive || currentPlayer !== 'O') return;
    
    let move;
    
    // Difficulty-based AI logic
    if (aiDifficulty === 10) {
        // Perfect AI (minimax algorithm)
        move = getBestMove();
    } else if (aiDifficulty >= 8) {
        // Very hard: 90% chance of best move, 10% random
        move = Math.random() < 0.9 ? getBestMove() : getRandomMove();
    } else if (aiDifficulty >= 6) {
        // Hard: 70% best move, 30% random
        move = Math.random() < 0.7 ? getBestMove() : getRandomMove();
    } else if (aiDifficulty >= 4) {
        // Medium: 50% best move, 50% random
        move = Math.random() < 0.5 ? getBestMove() : getRandomMove();
    } else if (aiDifficulty >= 2) {
        // Easy: 30% best move, 70% random
        move = Math.random() < 0.3 ? getBestMove() : getRandomMove();
    } else {
        // Very easy: completely random
        move = getRandomMove();
    }
    
    // Store AI move in history
    if (move !== -1) {
        moveHistory.push({
            index: move,
            player: 'O',
            board: [...gameBoard]
        });
        
        // Make the AI move
        makeMove(move);
    }
}

// Get a random available move
function getRandomMove() {
    const availableMoves = [];
    gameBoard.forEach((cell, index) => {
        if (cell === '') availableMoves.push(index);
    });
    
    if (availableMoves.length > 0) {
        return availableMoves[Math.floor(Math.random() * availableMoves.length)];
    }
    return -1; // No moves available
}

// Get the best move using minimax algorithm
function getBestMove() {
    let bestScore = -Infinity;
    let bestMove = -1;
    
    for (let i = 0; i < 9; i++) {
        // Check if spot is available
        if (gameBoard[i] === '') {
            gameBoard[i] = 'O';
            let score = minimax(gameBoard, 0, false);
            gameBoard[i] = '';
            
            if (score > bestScore) {
                bestScore = score;
                bestMove = i;
            }
        }
    }
    
    return bestMove;
}

// Minimax algorithm for perfect AI
function minimax(board, depth, isMaximizing) {
    // Check for terminal states
    const winner = checkWinner(board);
    if (winner !== null) {
        if (winner === 'O') return 10 - depth;
        if (winner === 'X') return depth - 10;
        return 0; // Draw
    }
    
    if (isMaximizing) {
    let bestScore = -Infinity;
        for (let i = 0; i < 9; i++) {
            if (board[i] === '') {
                board[i] = 'O';
                let score = minimax(board, depth + 1, false);
                board[i] = '';
                bestScore = Math.max(score, bestScore);
            }
        }
        return bestScore;
    } else {
        let bestScore = Infinity;
        for (let i = 0; i < 9; i++) {
            if (board[i] === '') {
                board[i] = 'X';
                let score = minimax(board, depth + 1, true);
                board[i] = '';
                bestScore = Math.min(score, bestScore);
            }
        }
        return bestScore;
    }
}

// Event listeners
cells.forEach(cell => cell.addEventListener('click', handleCellClick));
restartButton.addEventListener('click', resetGame);
newGameButton.addEventListener('click', resetEverything);

// Initialize the game
updateScoreDisplay();

// Check URL for game ID (for joining via link)
const urlParams = new URLSearchParams(window.location.search);
const gameId = urlParams.get('game');
if (gameId) {
    gameIdInput.value = gameId;
    setGameMode('online');
    setTimeout(() => joinOnlineGame(), 500);
}