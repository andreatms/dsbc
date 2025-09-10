// Sepolia network configuration (Ethereum testnet)
const SELECTED_NETWORK = 'sepolia';
let userAccount = null;
let web3 = null;
const IPFS_GATEWAY = 'https://dweb.link/ipfs';

const NETWORK_CONFIG = {
    chainId: '0xaa36a7', // 11155111 in hex
    chainName: 'Sepolia Testnet',
    rpcUrls: ['https://sepolia.infura.io/v3/6860a471dab74eabb92ab09f31c5bec9'],
    nativeCurrency: { name: 'SepoliaETH', symbol: 'ETH', decimals: 18 },
    blockExplorerUrls: ['https://sepolia.etherscan.io']
};

// Utility functions to format dates
function formatDate(timestamp) {
    if (!timestamp) return 'N/A';
    const date = new Date(timestamp * 1000);
    return date.toLocaleString('en-US', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Check if MetaMask is installed
function isMetaMaskInstalled() {
    return typeof window.ethereum !== 'undefined';
}

// MetaMask wallet connection
async function connectWallet() {
    if (!isMetaMaskInstalled()) {
        alert('MetaMask is not installed. Install MetaMask to continue.');
        window.open('https://metamask.io/download/', '_blank');
        return;
    }

    try {
        const accounts = await window.ethereum.request({
            method: 'eth_requestAccounts'
        });

        if (accounts.length > 0) {
            userAccount = accounts[0];
            web3 = new Web3(window.ethereum);
            updateWalletUI();
            checkNetwork();
        }
    } catch (error) {
        console.error('Wallet connection error:', error);
        updateWalletUI('error', 'Error connecting to wallet');
    }
}

// Update UI based on wallet status
function updateWalletUI(status = 'connected', message = null) {
    const sections = [
        'metamask-section',
        'documents-metamask-section', 
        'multisig-metamask-section',
        'invitations-metamask-section'
    ];
    
    const statuses = [
        'metamask-status',
        'documents-metamask-status',
        'multisig-metamask-status', 
        'invitations-metamask-status'
    ];

    if (status === 'connected' && userAccount) {
        const connectedHTML = `
            <h4><span class="material-icons" style="vertical-align: middle;">check_box</span> Wallet Connected</h4>
            <div class="wallet-info">
                <div><strong>Address:</strong></div>
                <div class="address-display">${userAccount}</div>
            </div>
            <button class="metamask-button" onclick="disconnectWallet()" style="margin-left: 10px;">
                <span class="material-icons" style="vertical-align: middle;">link_off</span> Disconnect
            </button>
        `;

        sections.forEach((sectionId, index) => {
            const section = document.getElementById(sectionId);
            const status = document.getElementById(statuses[index]);
            if (section && status) {
                section.className = 'metamask-section connected';
                status.innerHTML = connectedHTML;
            }
        });

        // Enable forms
        const buttons = [
            document.querySelector('#notarizeForm button[type="submit"]'),
            document.getElementById('load-documents'),
            document.getElementById('multisig-create-btn'),
            document.getElementById('load-my-requests'),
            document.getElementById('load-invitations')
        ];
        
        buttons.forEach(btn => {
            if (btn) btn.disabled = false;
        });

    } else if (status === 'error') {
        sections.forEach((sectionId, index) => {
            const section = document.getElementById(sectionId);
            const statusEl = document.getElementById(statuses[index]);
            if (section && statusEl) {
                section.className = 'metamask-section error';
                statusEl.innerHTML = `
                    <h4>❌ Connection Error</h4>
                    <p>${message}</p>
                    <button class="metamask-button" onclick="connectWallet()">
                        🔄 Retry
                    </button>
                `;
            }
        });
    } else {
        // Disconnected state
        const disconnectedHTML = `
            <h4><span class="material-icons" style="vertical-align: middle;">account_balance_wallet</span> Connect MetaMask</h4>
            <p style="margin-bottom: 10px;">Connect your MetaMask wallet to use the application</p>
            <button class="metamask-button" onclick="connectWallet()">
                <span class="material-icons" style="vertical-align: middle;">link</span> Connect Wallet
            </button>
        `;

        sections.forEach((sectionId, index) => {
            const section = document.getElementById(sectionId);
            const status = document.getElementById(statuses[index]);
            if (section && status) {
                section.className = 'metamask-section';
                status.innerHTML = disconnectedHTML;
            }
        });

        // Disable forms
        const buttons = [
            document.querySelector('#notarizeForm button[type="submit"]'),
            document.getElementById('load-documents'),
            document.getElementById('multisig-create-btn'),
            document.getElementById('load-my-requests'), 
            document.getElementById('load-invitations')
        ];
        
        buttons.forEach(btn => {
            if (btn) btn.disabled = true;
        });
    }
}

// Disconnect wallet
function disconnectWallet() {
    userAccount = null;
    web3 = null;
    updateWalletUI();
}

// Check and switch to Sepolia network if necessary
async function checkNetwork() {
    if (!web3 || !userAccount) return;

    try {
        const currentChainId = await web3.eth.getChainId();
        const expectedChainId = parseInt(NETWORK_CONFIG.chainId, 16);

        if (currentChainId !== expectedChainId) {
            document.getElementById('network-warning').style.display = 'block';

            // Try to switch network
            try {
                await window.ethereum.request({
                    method: 'wallet_switchEthereumChain',
                    params: [{ chainId: NETWORK_CONFIG.chainId }]
                });
                document.getElementById('network-warning').style.display = 'none';
            } catch (switchError) {
                // Network doesn't exist, try to add it
                if (switchError.code === 4902) {
                    try {
                        await window.ethereum.request({
                            method: 'wallet_addEthereumChain',
                            params: [NETWORK_CONFIG]
                        });
                        document.getElementById('network-warning').style.display = 'none';
                    } catch (addError) {
                        console.error('Error adding network:', addError);
                    }
                }
            }
        } else {
            document.getElementById('network-warning').style.display = 'none';
        }
    } catch (error) {
        console.error('Network check error:', error);
    }
}

// Listener for account/network changes on MetaMask
if (isMetaMaskInstalled()) {
    window.ethereum.on('accountsChanged', (accounts) => {
        if (accounts.length === 0) {
            disconnectWallet();
        } else {
            userAccount = accounts[0];
            updateWalletUI();
        }
    });

    window.ethereum.on('chainChanged', () => {
        window.location.reload();
    });
}

// Page tab management
function switchTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(tab => {
        tab.classList.remove('active');
    });
    document.querySelectorAll('.tab-button').forEach(btn => {
        btn.classList.remove('active');
    });

    document.getElementById(tabName).classList.add('active');
    event.target.classList.add('active');
}

// Subtab management
function switchSubtab(subtab) {
    document.querySelectorAll('.subtab-button').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.subtab-content').forEach(tab => tab.style.display = 'none');
    document.querySelector(`.subtab-button[onclick*="${subtab}"]`).classList.add('active');
    document.getElementById(subtab).style.display = 'block';
}

// IPFS checkbox management (UI)
document.getElementById('uploadToIPFS').addEventListener('change', function () {
    const checkboxGroup = document.getElementById('ipfs-checkbox-group');
    if (this.checked) {
        checkboxGroup.classList.add('checked');
    } else {
        checkboxGroup.classList.remove('checked');
    }
});

// Add after existing IPFS checkbox management
document.getElementById('multisigUploadToIPFS').addEventListener('change', function () {
    const checkboxGroup = document.getElementById('multisig-ipfs-checkbox-group');
    if (this.checked) {
        checkboxGroup.classList.add('checked');
    } else {
        checkboxGroup.classList.remove('checked');
    }
});

// Show results (success, error, info) in a UI card
function showResult(containerId, type, message, data = null) {
    const container = document.getElementById(containerId);
    let resultHtml = `<div class="result-card ${type}">`;

    if (type === 'success') {
        resultHtml += '<span class="material-icons" style="vertical-align: middle;">check_circle</span> ';
    } else if (type === 'error') {
        resultHtml += '<span class="material-icons" style="vertical-align: middle;">error</span> ';
    } else {
        resultHtml += '<span class="material-icons" style="vertical-align: middle;">info</span> ';
    }

    resultHtml += `<strong>${message}</strong>`;

    if (data) {
        resultHtml += '<div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.3);">';
        Object.entries(data).forEach(([key, value]) => {
            resultHtml += `<div style="margin-bottom: 8px;"><strong>${key}:</strong> ${value}</div>`;
        });
        resultHtml += '</div>';
    }

    resultHtml += '</div>';
    container.innerHTML = resultHtml;
}

// Utility to show/hide loading on buttons
function showLoading(button) {
    const btnText = button.querySelector('.btn-text');
    if (btnText) {
        btnText.innerHTML = '<span class="loading"></span>Processing...';
    } else {
        button.innerHTML = '<span class="loading"></span>Processing...';
    }
    button.disabled = true;
}

function hideLoading(button, originalText) {
    const btnText = button.querySelector('.btn-text');
    if (btnText) {
        btnText.innerHTML = originalText;
    } else {
        button.innerHTML = originalText;
    }
    button.disabled = false;
}

// Document verification form submission
document.getElementById('verifyForm').addEventListener('submit', async function (e) {
    e.preventDefault();

    const submitBtn = this.querySelector('button[type="submit"]');
    const originalText = '<span class="material-icons" style="vertical-align: middle;">search</span> Verify Document';

    showLoading(submitBtn);

    try {
        const formData = new FormData(this);

        const response = await fetch('/api/verify', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (response.ok) {
            if (result.exists) {
                // Determine if it's multi-sig
                const isMultiSig = result.isMultiSig;
                const hasSigners = result.signers && result.signers.length > 0;

                let resultData = {
                    'Token ID (NFT)': result.tokenId,
                    'Document Hash': result.documentHash,
                    'NFT Owner': result.notarizer,
                    'Notarization Date': formatDate(result.timestamp),
                    'Signature Type': isMultiSig ? '🟦 Multi-Signature' : '🟢 Single Signature',
                    'Network': 'SEPOLIA'
                };

                // ADD TRANSACTION HASH IF AVAILABLE
                if (result.transactionHash) {
                    resultData['Transaction Hash'] = `<a href="https://sepolia.etherscan.io/tx/${result.transactionHash}" target="_blank" style="color: black; text-decoration: underline;">${result.transactionHash}</a>`;
                }

                // Add metadata info
                if (result.metadata) {
                    if (result.metadata.title) {
                        resultData['Titolo'] = result.metadata.title;
                    }
                    if (result.metadata.description && result.metadata.description.trim()) {
                        resultData['Descrizione'] = result.metadata.description;
                    }
                }

                // Add IPFS info if available
                if (result.ipfs) {
                    resultData['IPFS CID'] = result.ipfs.cid;
                    resultData['IPFS URL'] = `<a href="${IPFS_GATEWAY}/${result.ipfs.cid}" target="_blank" style="color: black; text-decoration: underline;">Visualizza file</a>`;

                }

                // Add signers info for multi-sig documents
                if (isMultiSig && hasSigners) {
                    resultData['Number of Signers'] = result.signers.length;
                    
                    // Create signers list with proper formatting
                    let signersHtml = '<div style="margin-top: 8px;">';
                    result.signers.forEach((signer, index) => {
                        signersHtml += `<div style="margin: 4px 0; padding: 6px; background: rgba(255,255,255,0.1); border-radius: 4px; font-family: monospace; font-size: 0.9em;">`;
                        signersHtml += `<span style="color: #ffd700;">👤</span> ${signer}`;
                        signersHtml += `</div>`;
                    });
                    signersHtml += '</div>';
                    
                    resultData['Signers List'] = signersHtml;
                }

                // Create enhanced result display
                let resultHtml = `<div class="result-card success">`;
                resultHtml += '<span class="material-icons" style="vertical-align: middle;">check_circle</span> ';
                resultHtml += `<strong>Document found on blockchain! (NFT Found)</strong>`;

                // Add verification badges
                resultHtml += `<div style="margin: 15px 0; display: flex; gap: 10px; flex-wrap: wrap;">`;
                
                if (isMultiSig) {
                    resultHtml += `<span class="multisig-badge-verify"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">group</span> Multi-Signature</span>`;
                } else {
                    resultHtml += `<span class="single-sig-badge-verify"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">lock</span> Single Signature</span>`;
                }
                
                if (result.ipfs) {
                    resultHtml += `<span class="ipfs-badge-verify"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">cloud_done</span> IPFS</span>`;
                }
                
                resultHtml += `</div>`;

                // Add basic info
                resultHtml += '<div style="margin-top: 15px; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.3);">';
                
                // Basic document info
                Object.entries(resultData).forEach(([key, value]) => {
                    if (key !== 'Elenco Firmatari') {
                        resultHtml += `<div style="margin-bottom: 8px;"><strong>${key}:</strong> ${value}</div>`;
                    }
                });

                // Add signers section for multi-sig
                if (isMultiSig && hasSigners) {
                    resultHtml += `<div style="margin-top: 15px;">`;
                    resultHtml += `<div style="margin-bottom: 8px;"><strong><span class="material-icons" style="vertical-align: middle;">group</span> Firmatari del Documento (${result.signers.length}):</strong></div>`;
                    resultHtml += `<div class="signers-list-verify">`;
                    
                    result.signers.forEach((signer, idx) => {
                        resultHtml += `<div class="signer-item-verify">`;
                        resultHtml += `<span class="material-icons" style="vertical-align: middle; font-size: 16px; color: #ffd700;">person</span>`;
                        resultHtml += `<span style="font-family: monospace;">${signer}</span>`;
                        resultHtml += `<span style="color: #ddd; font-size: 0.8em;">(Firmatario ${idx + 1})</span>`;
                        resultHtml += `</div>`;
                    });
                    
                    resultHtml += `</div></div>`;
                }

                resultHtml += '</div></div>';

                document.getElementById('verify-result').innerHTML = resultHtml;

            } else {
                showResult('verify-result', 'error', 'Document not found on blockchain', {
                    'Verified Hash': result.documentHash,
                    'Status': 'Not notarized'
                });
            }
        } else {
            showResult('verify-result', 'error', result.error || 'Error during verification');
        }
    } catch (error) {
        console.error('Error:', error);
        showResult('verify-result', 'error', 'Server connection error');
    } finally {
        hideLoading(submitBtn, originalText);
    }
});

// File input management (UI)
function setupFileInput(inputId, labelId) {
    const fileInput = document.getElementById(inputId);
    const fileLabel = document.getElementById(labelId);

    if (fileInput && fileLabel) {
        fileInput.addEventListener('change', function (e) {
            const file = e.target.files[0];
            const labelElement = fileInput.parentElement.querySelector('.file-input-label');

            if (file) {
                fileLabel.textContent = `📄 ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
                labelElement.classList.add('has-file');
            } else {
                fileLabel.textContent = '📁 Click to select a file (Max. 10MB)';
                labelElement.classList.remove('has-file');
            }
        });
    }
}

setupFileInput('document', 'file-label-text');
setupFileInput('verifyDocument', 'verify-file-label-text');
setupFileInput('multisig-document', 'multisig-file-label-text');

// Verification method change management (file/hash)
document.querySelectorAll('input[name="verifyMethod"]').forEach(radio => {
    radio.addEventListener('change', function () {
        const fileGroup = document.getElementById('verify-file-group');
        const hashGroup = document.getElementById('verify-hash-group');

        if (this.value === 'file') {
            fileGroup.style.display = 'block';
            hashGroup.style.display = 'none';
            document.getElementById('verifyDocument').required = true;
            document.getElementById('documentHash').required = false;
        } else {
            fileGroup.style.display = 'none';
            hashGroup.style.display = 'block';
            document.getElementById('verifyDocument').required = false;
            document.getElementById('documentHash').required = true;
        }
    });
});

// Document notarization form submission
document.getElementById('notarizeForm').addEventListener('submit', async function (e) {
    e.preventDefault();

    if (!userAccount) {
        alert('Connect your MetaMask wallet first');
        return;
    }

    const titleInput = document.getElementById('title');
    const title = titleInput.value.trim();
    
    if (!title) {
        alert('Document title is required');
        titleInput.focus();
        return;
    }

    const submitBtn = this.querySelector('button[type="submit"]');
    const originalText = '<span class="material-icons" style="vertical-align: middle;">lock</span> Notarize Document';

    showLoading(submitBtn);

    try {
        const formData = new FormData(this);
        formData.append('userAddress', userAccount);

        const uploadToIPFS = document.getElementById('uploadToIPFS').checked;
        formData.append('uploadToIPFSFlag', uploadToIPFS.toString());

        const response = await fetch('/api/notarize', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (response.ok && result.success) {
            let statusMessage = 'Transaction sent! Waiting for confirmation...';
            let statusData = {
                'Transaction Hash': 'Preparing...',
                'Status': 'Waiting for confirmation on Sepolia'
            };

            if (result.ipfs) {
                statusMessage = 'File uploaded to IPFS! Transaction sent...';
                statusData['IPFS CID'] = result.ipfs.cid;
                statusData['IPFS URL'] = `<a href="${result.ipfs.url}" target="_blank" style="color: white; text-decoration: underline;">View file</a>`;
            }

            const txHash = await window.ethereum.request({
                method: 'eth_sendTransaction',
                params: [result.transactionData]
            });

            statusData['Transaction Hash'] = txHash;
            showResult('notarize-result', 'info', statusMessage, statusData);

            let confirmAttempts = 0;
            const maxConfirmAttempts = 3;

            while (confirmAttempts < maxConfirmAttempts) {
                try {
                    const confirmResponse = await fetch('/api/confirm-transaction', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            transactionHash: txHash,
                            type: 'notarize',
                            documentHash: result.documentHash
                        })
                    });

                    const confirmResult = await confirmResponse.json();

                    if (confirmResponse.ok && confirmResult.success) {
                        let successData = {
                            'NFT Token ID': confirmResult.tokenId || 'N/A',
                            'Document Hash': confirmResult.documentHash,
                            'Transaction Hash': confirmResult.transactionHash,
                            'Block': confirmResult.blockNumber,
                            'Gas Used': confirmResult.gasUsed,
                            'Network': 'SEPOLIA'
                        };

                        if (result.ipfs) {
                            successData['IPFS CID'] = result.ipfs.cid;
                            successData['IPFS Gateway'] = `<a href="${IPFS_GATEWAY}/${result.ipfs.cid}" target="_blank" style="color: white; text-decoration: underline;">Download file</a>`;
                        }

                        showResult('notarize-result', 'success', 'NFT Document created successfully!', successData);
                        this.reset();
                        document.getElementById('file-label-text').innerHTML = '<span class="material-icons" style="vertical-align: middle;">attach_file</span> Click to select a file (Max. 10MB)';
                        document.querySelector('.file-input-label').classList.remove('has-file');
                        document.getElementById('ipfs-checkbox-group').classList.remove('checked');
                        break;
                    } else if (confirmResponse.status === 408) {
                        showResult('notarize-result', 'info', 'Transaction processing...', {
                            'Transaction Hash': txHash,
                            'Status': 'Transaction sent but requires more time for confirmation',
                            'Nota': 'Controlla il tuo wallet o Etherscan per lo stato della transazione'
                        });
                        break;
                    } else {
                        confirmAttempts++;
                        if (confirmAttempts >= maxConfirmAttempts) {
                            showResult('notarize-result', 'error', confirmResult.error || 'Errore durante la conferma');
                        } else {
                            await new Promise(resolve => setTimeout(resolve, 5000));
                        }
                    }
                } catch (confirmError) {
                    console.error('Confirmation error:', confirmError);
                    confirmAttempts++;
                    if (confirmAttempts >= maxConfirmAttempts) {
                        showResult('notarize-result', 'error', 'Errore durante la conferma della transazione');
                    }
                }
            }
        } else {
            showResult('notarize-result', 'error', result.error || 'Error during transaction preparation');
        }
    } catch (error) {
        console.error('Error:', error);
        if (error.code === 4001) {
            showResult('notarize-result', 'error', 'Transaction rejected by user');
        } else {
            showResult('notarize-result', 'error', 'Error sending transaction: ' + error.message);
        }
    } finally {
        hideLoading(submitBtn, originalText);
    }
});

// Loading user's NFT documents (UPDATED: Enhanced badges and better organization)
document.getElementById('load-documents').addEventListener('click', async function () {
    if (!userAccount) {
        alert('Connect your MetaMask wallet first');
        return;
    }

    const submitBtn = this;
    const originalText = '<span class="material-icons" style="vertical-align: middle;">search</span> Load My Documents';

    showLoading(submitBtn);

    try {
        const response = await fetch(`/api/user-documents/${userAccount}`);
        const result = await response.json();

        if (response.ok) {
            let resultHtml = `<div class="result-card info">`;
            resultHtml += `<strong><span class="material-icons" style="vertical-align: middle;">account_balance_wallet</span> Documenti trovati: ${result.count}</strong>`;
            resultHtml += `<div style="margin-top: 10px;"><strong>Indirizzo:</strong> ${result.address}</div>`;
            resultHtml += `<div><strong>Rete:</strong> SEPOLIA</div>`;
            
            // Add summary of document types
            if (result.ownedCount || result.signedCount) {
                resultHtml += `<div style="margin-top: 10px; display: flex; gap: 15px; flex-wrap: wrap;">`;
                if (result.ownedCount > 0) {
                    resultHtml += `<span class="summary-badge owner"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">person</span> Autore: ${result.ownedCount}</span>`;
                }
                if (result.signedCount > 0) {
                    resultHtml += `<span class="summary-badge signer"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">edit</span> Firmatario: ${result.signedCount}</span>`;
                }
                resultHtml += `</div>`;
            }
            
            resultHtml += `</div>`;

            if (result.documents && result.documents.length > 0) {
                // Separate documents by relationship type
                const ownedDocs = result.documents.filter(doc => doc.relationshipType === 'owner');
                const signedDocs = result.documents.filter(doc => doc.relationshipType === 'signer');

                resultHtml += '<div class="document-list" style="margin-top: 20px;">';

                // Show owned documents first
                if (ownedDocs.length > 0) {
                    resultHtml += `<div class="document-section">`;
                    resultHtml += `<h4 style="margin-bottom: 15px; color: #007bff;"><span class="material-icons" style="vertical-align: middle;">person</span> Documenti di cui sei Autore (${ownedDocs.length})</h4>`;
                    
                    ownedDocs.forEach((doc) => {
                        resultHtml += generateDocumentHTML(doc, userAccount, true);
                    });
                    
                    resultHtml += `</div>`;
                }

                // Show signed documents
                if (signedDocs.length > 0) {
                    resultHtml += `<div class="document-section" style="margin-top: 30px;">`;
                    resultHtml += `<h4 style="margin-bottom: 15px; color: #28a745;"><span class="material-icons" style="vertical-align: middle;">edit</span> Documenti di cui sei Firmatario (${signedDocs.length})</h4>`;
                    
                    signedDocs.forEach((doc) => {
                        resultHtml += generateDocumentHTML(doc, userAccount, false);
                    });
                    
                    resultHtml += `</div>`;
                }

                resultHtml += '</div>';
            } else {
                resultHtml += '<div style="margin-top: 20px; padding: 20px; background: #f8f9fa; border-radius: 8px; text-align: center; color: #6c757d;">Nessun documento trovato per questo indirizzo.</div>';
            }

            document.getElementById('documents-result').innerHTML = resultHtml;
        } else {
            showResult('documents-result', 'error', result.error || 'Errore durante il caricamento dei documenti');
        }
    } catch (error) {
        console.error('Error:', error);
        showResult('documents-result', 'error', 'Errore di connessione al server');
    } finally {
        hideLoading(submitBtn, originalText);
    }
});

// NEW: Function to generate document HTML
function generateDocumentHTML(doc, userAccount, isOwner) {
    const hasIPFS = doc.ipfs && doc.ipfs.cid;
    const isMultiSig = doc.isMultiSig;

    // NEW: Controlla se l'utente è anche firmatario
    let isSigner = false;
    if (doc.signers && Array.isArray(doc.signers)) {
        isSigner = doc.signers.some(
            signer => signer.toLowerCase() === userAccount.toLowerCase()
        );
    }

    let itemClass = 'document-item';
    if (hasIPFS) itemClass += ' has-ipfs';
    if (isMultiSig) itemClass += ' multisig';
    if (isOwner) itemClass += ' owner-doc';
    else itemClass += ' signer-doc';

    let resultHtml = `<div class="${itemClass}">`;
    
    // Header with badges
    resultHtml += `<div style="display: flex; align-items: center; gap: 10px; margin-bottom: 12px; flex-wrap: wrap;">`;
    resultHtml += `<strong>NFT #${doc.tokenId}</strong>`;
    
    // BADGES: Mostra entrambi se necessario
    if (isOwner) {
        resultHtml += `<span class="relationship-badge owner-badge"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">person</span> Autore</span>`;
    }
    if (isSigner) {
        resultHtml += `<span class="relationship-badge signer-badge"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">edit</span> Firmatario</span>`;
    }

    // Signature type badge
    if (isMultiSig) {
        resultHtml += `<span class="multisig-badge"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">group</span> Multi-Firma</span>`;
    } else {
        resultHtml += `<span class="single-sig-badge"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">lock</span> Firma Singola</span>`;
    }

    // IPFS badge
    if (hasIPFS) {
        resultHtml += `<span class="ipfs-badge"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">cloud_done</span> IPFS</span>`;
    }
    
    resultHtml += `</div>`;

    // Document title (NEW)
    const documentTitle = doc.metadata?.title || 'Untitled document';
    resultHtml += `<div class="document-title" style="font-size: 1.1em; font-weight: bold; margin-bottom: 8px; color: #333;">${documentTitle}</div>`;

    // Document hash and owner info
    resultHtml += `<div class="document-hash">Hash: ${doc.hash}</div>`;
    // ADD TRANSACTION HASH IF AVAILABLE
    if (doc.transactionHash) {
        resultHtml += `<div class="document-txhash"><small><strong>Transaction Hash:</strong> <a href="https://sepolia.etherscan.io/tx/${doc.transactionHash}" target="_blank" style="color: #007bff; text-decoration: underline;">${doc.transactionHash}</a></small></div>`;
    }
    if (!isOwner) {
        resultHtml += `<div style="margin-top: 4px;"><small><strong>NFT Owner:</strong> ${doc.notarizer}</small></div>`;
    }
    
    // Basic info with separated title and description
    resultHtml += `<div style="margin-top: 8px;">`;
    resultHtml += `<small><strong>Date:</strong> ${formatDate(doc.timestamp)}</small><br>`;
    
    // Show description only if exists
    const description = doc.metadata?.description;
    if (description && description.trim()) {
        resultHtml += `<small><strong>Description:</strong> ${description}</small>`;
    }
    resultHtml += `</div>`;

    // Signers for multi-sig documents
    if (isMultiSig && doc.signers && doc.signers.length > 0) {
        resultHtml += `<div class="signers-info" style="margin-top: 12px;">`;
        resultHtml += `<div style="margin-bottom: 8px;"><strong><span class="material-icons" style="vertical-align: middle;">group</span> All Signers (${doc.signers.length}):</strong></div>`;
        resultHtml += `<div class="signers-list">`;
        
        doc.signers.forEach((signer, idx) => {
            const isCurrentUser = signer.toLowerCase() === userAccount.toLowerCase();
            const signerClass = isCurrentUser ? 'current-user' : '';
            resultHtml += `<div class="signer-item ${signerClass}">`;
            resultHtml += `<span class="material-icons" style="vertical-align: middle; font-size: 16px;">${isCurrentUser ? 'account_circle' : 'person'}</span>`;
            resultHtml += `${signer}`;
            if (isCurrentUser) resultHtml += ` <small>(Tu)</small>`;
            resultHtml += `</div>`;
        });
        
        resultHtml += `</div></div>`;
    }

    // IPFS section
    if (hasIPFS) {
        resultHtml += `<div class="ipfs-info" style="margin-top: 12px;">`;
        resultHtml += `<div style="margin-bottom: 8px;"><strong><span class="material-icons" style="vertical-align: middle;">public</span> IPFS Storage:</strong></div>`;
        resultHtml += `<div style="font-family: monospace; font-size: 0.8rem; margin-bottom: 8px;">CID: ${doc.ipfs.cid}</div>`;
        resultHtml += `<div style="display: flex; gap: 10px; flex-wrap: wrap;">`;
        resultHtml += `<a href="${IPFS_GATEWAY}/${doc.ipfs.cid}" target="_blank" class="btn-download">`;
        resultHtml += `<span class="material-icons" style="vertical-align: middle;">download</span> Download File</a>`;
        resultHtml += `</div></div>`;
    }

    resultHtml += `</div>`;
    return resultHtml;
}

// Dynamic signers management
function addSigner() {
    const container = document.getElementById('signers-container');
    const signerInput = document.createElement('div');
    signerInput.className = 'signer-input';
    signerInput.innerHTML = `
        <input type="text" placeholder="0x... (indirizzo Ethereum)" pattern="^0x[a-fA-F0-9]{40}$">
        <button type="button" onclick="removeSigner(this)" class="btn-remove">
            <span class="material-icons">remove</span>
        </button>
    `;
    container.appendChild(signerInput);
    updateRequiredSignaturesMax();
}

function removeSigner(button) {
    const container = document.getElementById('signers-container');
    if (container.children.length > 1) {
        button.parentElement.remove();
        updateRequiredSignaturesMax();
    }
}

function updateRequiredSignaturesMax() {
    const signerInputs = document.querySelectorAll('#signers-container .signer-input');
    const requiredSignaturesInput = document.getElementById('required-signatures');
    requiredSignaturesInput.max = signerInputs.length;
    
    if (parseInt(requiredSignaturesInput.value) > signerInputs.length) {
        requiredSignaturesInput.value = signerInputs.length;
    }
}

// Crea richiesta multi-sig
async function createMultiSigRequest() {
    if (!userAccount) {
        alert('Connetti prima il tuo wallet MetaMask');
        return;
    }

    const documentInput = document.getElementById('multisig-document');
    const titleInput = document.getElementById('multisig-title');
    const metadataInput = document.getElementById('multisig-metadata');
    const requiredSignatures = document.getElementById('required-signatures').value;
    
    if (!documentInput.files[0]) {
        alert('Seleziona un documento');
        return;
    }

    const title = titleInput.value.trim();
    if (!title) {
        alert('Il titolo del documento è obbligatorio');
        titleInput.focus();
        return;
    }

    // Raccogli indirizzi firmatari
    const signerInputs = document.querySelectorAll('#signers-container input[type="text"]');
    const signers = [];
    
    for (const input of signerInputs) {
        const address = input.value.trim();
        if (address) {
            if (!/^0x[a-fA-F0-9]{40}$/i.test(address)) {
                alert(`Indirizzo non valido: ${address}`);
                return;
            }
            if (signers.includes(address.toLowerCase())) {
                alert(`Indirizzo duplicato: ${address}`);
                return;
            }
            signers.push(address);
        }
    }

    if (signers.length === 0) {
        alert('Aggiungi almeno un firmatario');
        return;
    }

    if (parseInt(requiredSignatures) > signers.length) {
        alert('Il numero di firme richieste non può essere superiore al numero di firmatari');
        return;
    }

    const submitBtn = document.getElementById('multisig-create-btn');
    const originalText = '<span class="material-icons" style="vertical-align: middle;">group</span> Crea Richiesta Multi-Firma';

    showLoading(submitBtn);

    try {
        const formData = new FormData();
        formData.append('document', documentInput.files[0]);
        formData.append('multisig-title', title);
        formData.append('multisig-metadata', metadataInput.value);
        formData.append('userAddress', userAccount);
        formData.append('signers', JSON.stringify(signers));
        formData.append('requiredSignatures', requiredSignatures);

        // ADD: IPFS flag for multi-sig
        const uploadToIPFS = document.getElementById('multisigUploadToIPFS').checked;
        formData.append('uploadToIPFSFlag', uploadToIPFS.toString());

        const response = await fetch('/api/create-multisig', {
            method: 'POST',
            body: formData
        });

        const result = await response.json();

        if (response.ok && result.success) {
            // Prepare transaction message
            let statusMessage = 'Transazione inviata! Attendere conferma...';
            let statusData = {
                'Hash Transazione': 'In preparazione...',
                'Status': 'In attesa di conferma su Sepolia'
            };

            // Add IPFS info if uploaded
            if (result.ipfs && result.ipfs.cid) {
                statusMessage = 'File caricato su IPFS! Transazione inviata...';
                statusData['IPFS CID'] = result.ipfs.cid;
                statusData['IPFS URL'] = `<a href="${result.ipfs.url}" target="_blank" style="color: white; text-decoration: underline;">Visualizza file</a>`;
            }

            const txHash = await window.ethereum.request({
                method: 'eth_sendTransaction',
                params: [result.transactionData]
            });

            statusData['Hash Transazione'] = txHash;
            statusData['Firmatari Invitati'] = signers.length;
            statusData['Firme Richieste'] = requiredSignatures;

            showResult('multisig-create-result', 'info', statusMessage, statusData);

            // Wait for confirmation
            const confirmResponse = await fetch('/api/confirm-transaction', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    transactionHash: txHash,
                    type: 'multisig-request'
                })
            });

            const confirmResult = await confirmResponse.json();

            if (confirmResponse.ok && confirmResult.success) {
                let successData = {
                    'ID Richiesta': confirmResult.pendingId || 'N/A',
                    'Hash Transazione': confirmResult.transactionHash,
                    'Blocco': confirmResult.blockNumber,
                    'Firmatari Invitati': signers.length,
                    'Firme Richieste': requiredSignatures,
                    'Status': 'In attesa di firme'
                };

                // Add IPFS info to success message
                if (result.ipfs && result.ipfs.cid) {
                    successData['IPFS CID'] = result.ipfs.cid;
                    successData['IPFS Gateway'] = `<a href="${result.ipfs.url}" target="_blank" style="color: white; text-decoration: underline;">Visualizza file</a>`;
                }

                showResult('multisig-create-result', 'success', 'Richiesta Multi-Firma creata con successo!', successData);

                // Clear form
                document.getElementById('multisigForm').reset();
                document.getElementById('signers-container').innerHTML = `
                    <div class="signer-input">
                        <input type="text" placeholder="0x... (indirizzo Ethereum)" pattern="^0x[a-fA-F0-9]{40}$">
                        <button type="button" onclick="removeSigner(this)" class="btn-remove">
                            <span class="material-icons">remove</span>
                        </button>
                    </div>
                `;
                document.getElementById('multisig-ipfs-checkbox-group').classList.remove('checked');
            } else {
                showResult('multisig-create-result', 'error', confirmResult.error || 'Errore durante la conferma');
            }

        } else {
            showResult('multisig-create-result', 'error', result.error || 'Errore durante la creazione della richiesta');
        }
    } catch (error) {
        console.error('Error:', error);
        if (error.code === 4001) {
            showResult('multisig-create-result', 'error', 'Transazione rifiutata dall\'utente');
        } else {
            showResult('multisig-create-result', 'error', 'Errore durante l\'invio: ' + error.message);
        }
    } finally {
        hideLoading(submitBtn, originalText);
    }
}

// Modifica la funzione di caricamento documenti per mostrare multi-sig e firmatari
document.getElementById('load-documents').addEventListener('click', async function () {
    if (!userAccount) {
        alert('Connetti prima il tuo wallet MetaMask');
        return;
    }

    const submitBtn = this;
    const originalText = '<span class="material-icons" style="vertical-align: middle;">search</span> Carica I Miei Documenti';

    showLoading(submitBtn);

    try {
        const response = await fetch(`/api/user-documents/${userAccount}`);
        const result = await response.json();

        if (response.ok) {
            let resultHtml = `<div class="result-card info">`;
            resultHtml += `<strong><span class="material-icons" style="vertical-align: middle;">account_balance_wallet</span> Documenti trovati: ${result.count}</strong>`;
            resultHtml += `<div style="margin-top: 10px;"><strong>Indirizzo:</strong> ${result.address}</div>`;
            resultHtml += `<div><strong>Rete:</strong> SEPOLIA</div>`;
            
            // Add summary of document types
            if (result.ownedCount || result.signedCount) {
                resultHtml += `<div style="margin-top: 10px; display: flex; gap: 15px; flex-wrap: wrap;">`;
                if (result.ownedCount > 0) {
                    resultHtml += `<span class="summary-badge owner"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">person</span> Autore: ${result.ownedCount}</span>`;
                }
                if (result.signedCount > 0) {
                    resultHtml += `<span class="summary-badge signer"><span class="material-icons" style="vertical-align: middle; font-size: 16px;">edit</span> Firmatario: ${result.signedCount}</span>`;
                }
                resultHtml += `</div>`;
            }
            
            resultHtml += `</div>`;

            if (result.documents && result.documents.length > 0) {
                // Separate documents by relationship type
                const ownedDocs = result.documents.filter(doc => doc.relationshipType === 'owner');
                const signedDocs = result.documents.filter(doc => doc.relationshipType === 'signer');

                resultHtml += '<div class="document-list" style="margin-top: 20px;">';

                // Show owned documents first
                if (ownedDocs.length > 0) {
                    resultHtml += `<div class="document-section">`;
                    resultHtml += `<h4 style="margin-bottom: 15px; color: #007bff;"><span class="material-icons" style="vertical-align: middle;">person</span> Documenti di cui sei Autore (${ownedDocs.length})</h4>`;
                    
                    ownedDocs.forEach((doc) => {
                        resultHtml += generateDocumentHTML(doc, userAccount, true);
                    });
                    
                    resultHtml += `</div>`;
                }

                // Show signed documents
                if (signedDocs.length > 0) {
                    resultHtml += `<div class="document-section" style="margin-top: 30px;">`;
                    resultHtml += `<h4 style="margin-bottom: 15px; color: #28a745;"><span class="material-icons" style="vertical-align: middle;">edit</span> Documenti di cui sei Firmatario (${signedDocs.length})</h4>`;
                    
                    signedDocs.forEach((doc) => {
                        resultHtml += generateDocumentHTML(doc, userAccount, false);
                    });
                    
                    resultHtml += `</div>`;
                }

                resultHtml += '</div>';
            } else {
                resultHtml += '<div style="margin-top: 20px; padding: 20px; background: #f8f9fa; border-radius: 8px; text-align: center; color: #6c757d;">Nessun documento trovato per questo indirizzo.</div>';
            }

            document.getElementById('documents-result').innerHTML = resultHtml;
        } else {
            showResult('documents-result', 'error', result.error || 'Errore durante il caricamento dei documenti');
        }
    } catch (error) {
        console.error('Error:', error);
        showResult('documents-result', 'error', 'Errore di connessione al server');
    } finally {
        hideLoading(submitBtn, originalText);
    }
});

// NEW: Load user's multi-sig requests
async function loadMyRequests() {
    if (!userAccount) {
        alert('Connetti prima il tuo wallet MetaMask');
        return;
    }

    const submitBtn = document.getElementById('load-my-requests');
    const originalText = '<span class="material-icons" style="vertical-align: middle;">search</span> Carica Le Mie Richieste';

    showLoading(submitBtn);

    try {
        const response = await fetch(`/api/my-requests/${userAccount}`);
        const result = await response.json();

        if (response.ok) {
            let resultHtml = `<div class="result-card info">`;
            resultHtml += `<strong><span class="material-icons" style="vertical-align: middle;">list</span> Richieste trovate: ${result.count}</strong>`;
            resultHtml += `<div style="margin-top: 10px;"><strong>Indirizzo:</strong> ${userAccount}</div>`;
            resultHtml += `<div><strong>Rete:</strong> SEPOLIA</div>`;
            resultHtml += `</div>`;

            if (result.requests && result.requests.length > 0) {
                resultHtml += '<div class="requests-list" style="margin-top: 20px;">';
                
                result.requests.forEach((request) => {
                    const isExpired = request.expired;
                    const isExecuted = request.executed;
                    const signaturesCount = request.signaturesCount;
                    const requiredSignatures = request.requiredSignatures;
                    const progress = Math.round((signaturesCount / requiredSignatures) * 100);
                    
                    let statusClass = 'pending';
                    let statusText = 'In Attesa';
                    let statusIcon = 'schedule';
                    
                    if (isExecuted) {
                        statusClass = 'executed';
                        statusText = 'Completato';
                        statusIcon = 'check_circle';
                    } else if (isExpired) {
                        statusClass = 'expired';
                        statusText = 'Scaduto';
                        statusIcon = 'cancel';
                    }

                    resultHtml += `<div class="request-item ${statusClass}">`;
                    
                    // Header
                    resultHtml += `<div style="display: flex; justify-content: between; align-items: center; margin-bottom: 12px;">`;
                    resultHtml += `<strong>Richiesta #${request.pendingId}</strong>`;
                    resultHtml += `<span class="status-badge ${statusClass}">`;
                    resultHtml += `<span class="material-icons" style="vertical-align: middle; font-size: 16px;">${statusIcon}</span>`;
                    resultHtml += ` ${statusText}</span>`;
                    resultHtml += `</div>`;

                    // Document info
                    resultHtml += `<div class="document-hash">Hash: ${request.documentHash}</div>`;
                    resultHtml += `<div style="margin-top: 8px;">`;
                    resultHtml += `<small><strong>Data Creazione:</strong> ${formatDate(request.timestamp)}</small><br>`;
                    
                    // Parse metadata
                    let description = 'Nessuna descrizione';
                    try {
                        const metadata = JSON.parse(request.metadata);
                        description = metadata.description || 'Nessuna descrizione';
                    } catch (e) {
                        description = request.metadata || 'Nessuna descrizione';
                    }
                    resultHtml += `<small><strong>Descrizione:</strong> ${description}</small>`;
                    resultHtml += `</div>`;

                    // Progress bar
                    resultHtml += `<div style="margin: 15px 0;">`;
                    resultHtml += `<div style="display: flex; justify-content: space-between; margin-bottom: 5px;">`;
                    resultHtml += `<strong>Progresso Firme:</strong>`;
                    resultHtml += `<span>${signaturesCount}/${requiredSignatures} (${progress}%)</span>`;
                    resultHtml += `</div>`;
                    resultHtml += `<div class="progress-bar">`;
                    resultHtml += `<div class="progress-fill" style="width: ${progress}%"></div>`;
                    resultHtml += `</div></div>`;

                    // Signers status
                    if (request.signingStatus && request.signingStatus.invitedSigners) {
                        resultHtml += `<div class="signers-status" style="margin-top: 15px;">`;
                        resultHtml += `<div style="margin-bottom: 8px;"><strong><span class="material-icons" style="vertical-align: middle;">group</span> Stato Firmatari:</strong></div>`;
                        resultHtml += `<div class="signers-list">`;
                        
                        request.signingStatus.invitedSigners.forEach((signer, idx) => {
                            const hasSigned = request.signingStatus.signed[idx];
                            const isCurrentUser = signer.toLowerCase() === userAccount.toLowerCase();
                            
                            resultHtml += `<div class="signer-item ${hasSigned ? 'signed' : 'unsigned'} ${isCurrentUser ? 'current-user' : ''}">`;
                            resultHtml += `<span class="material-icons" style="vertical-align: middle; font-size: 16px;">${hasSigned ? 'check_circle' : 'schedule'}</span>`;
                            resultHtml += `${signer}`;
                            if (isCurrentUser) resultHtml += ` <small>(Tu)</small>`;
                            resultHtml += `<span class="signature-status">${hasSigned ? 'Firmato' : 'In Attesa'}</span>`;
                            resultHtml += `</div>`;
                        });
                        
                        resultHtml += `</div></div>`;
                    }

                    // Actions
                    if (!isExecuted && !isExpired) {
                        resultHtml += `<div class="request-actions" style="margin-top: 15px;">`;
                        resultHtml += `<button class="btn btn-danger" onclick="cancelRequest('${request.pendingId}')">`;
                        resultHtml += `<span class="material-icons" style="vertical-align: middle;">cancel</span> Annulla Richiesta`;
                        resultHtml += `</button>`;
                        resultHtml += `</div>`;
                    }

                    resultHtml += `</div>`;
                });
                
                resultHtml += '</div>';
            } else {
                resultHtml += '<div style="margin-top: 20px; padding: 20px; background: #f8f9fa; border-radius: 8px; text-align: center; color: #6c757d;">Nessuna richiesta multi-firma trovata.</div>';
            }

            document.getElementById('my-requests-result').innerHTML = resultHtml;
        } else {
            showResult('my-requests-result', 'error', result.error || 'Errore durante il caricamento delle richieste');
        }
    } catch (error) {
        console.error('Error:', error);
        showResult('my-requests-result', 'error', 'Errore di connessione al server');
    } finally {
        hideLoading(submitBtn, originalText);
    }
};

// NEW: Load user's invitations to sign
async function loadInvitations() {
    if (!userAccount) {
        alert('Connetti prima il tuo wallet MetaMask');
        return;
    }

    const submitBtn = document.getElementById('load-invitations');
    const originalText = '<span class="material-icons" style="vertical-align: middle;">mail</span> Carica Inviti';

    showLoading(submitBtn);

    try {
        const response = await fetch(`/api/invitations/${userAccount}`);
        const result = await response.json();

        if (response.ok) {
            let resultHtml = `<div class="result-card info">`;
            resultHtml += `<strong><span class="material-icons" style="vertical-align: middle;">mail</span> Inviti trovati: ${result.count}</strong>`;
            resultHtml += `<div style="margin-top: 10px;"><strong>Indirizzo:</strong> ${userAccount}</div>`;
            resultHtml += `<div><strong>Rete:</strong> SEPOLIA</div>`;
            resultHtml += `</div>`;

            if (result.invitations && result.invitations.length > 0) {
                resultHtml += '<div class="invitations-list" style="margin-top: 20px;">';
                
                result.invitations.forEach((invitation) => {
                    const isExpired = invitation.expired;
                    const isExecuted = invitation.executed;
                    const hasSigned = invitation.hasSigned;
                    const signaturesCount = invitation.signaturesCount;
                    const requiredSignatures = invitation.requiredSignatures;
                    const progress = Math.round((signaturesCount / requiredSignatures) * 100);
                    
                    let statusClass = 'pending';
                    let statusText = 'In Attesa Firma';
                    let statusIcon = 'schedule';
                    
                    if (isExecuted) {
                        statusClass = 'executed';
                        statusText = 'Completato';
                        statusIcon = 'check_circle';
                    } else if (isExpired) {
                        statusClass = 'expired';
                        statusText = 'Scaduto';
                        statusIcon = 'cancel';
                    } else if (hasSigned) {
                        statusClass = 'signed';
                        statusText = 'Firmato da Te';
                        statusIcon = 'verified';
                    }

                    resultHtml += `<div class="invitation-item ${statusClass}">`;
                    
                    // Header
                    resultHtml += `<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;">`;
                    resultHtml += `<strong>Invito #${invitation.pendingId}</strong>`;
                    resultHtml += `<span class="status-badge ${statusClass}">`;
                    resultHtml += `<span class="material-icons" style="vertical-align: middle; font-size: 16px;">${statusIcon}</span>`;
                    resultHtml += ` ${statusText}</span>`;
                    resultHtml += `</div>`;

                    // Document info
                    resultHtml += `<div class="document-hash">Hash: ${invitation.documentHash}</div>`;
                    resultHtml += `<div style="margin-top: 4px;"><small><strong>Richiedente:</strong> ${invitation.requester}</small></div>`;
                    resultHtml += `<div style="margin-top: 8px;">`;
                    resultHtml += `<small><strong>Data Creazione:</strong> ${formatDate(invitation.timestamp)}</small><br>`;
                    
                    // Parse metadata
                    let description = 'Nessuna descrizione';
                    try {
                        const metadata = JSON.parse(invitation.metadata);
                        description = metadata.description || 'Nessuna descrizione';
                    } catch (e) {
                        description = invitation.metadata || 'Nessuna descrizione';
                    }
                    resultHtml += `<small><strong>Descrizione:</strong> ${description}</small>`;
                    resultHtml += `</div>`;

                    // Progress bar
                    resultHtml += `<div style="margin: 15px 0;">`;
                    resultHtml += `<div style="display: flex; justify-content: space-between; margin-bottom: 5px;">`;
                    resultHtml += `<strong>Progresso Firme:</strong>`;
                    resultHtml += `<span>${signaturesCount}/${requiredSignatures} (${progress}%)</span>`;
                    resultHtml += `</div>`;
                    resultHtml += `<div class="progress-bar">`;
                    resultHtml += `<div class="progress-fill" style="width: ${progress}%"></div>`;
                    resultHtml += `</div></div>`;

                    // Signers status
                    if (invitation.signingStatus && invitation.signingStatus.invitedSigners) {
                        resultHtml += `<div class="signers-status" style="margin-top: 15px;">`;
                        resultHtml += `<div style="margin-bottom: 8px;"><strong><span class="material-icons" style="vertical-align: middle;">group</span> Stato Firmatari:</strong></div>`;
                        resultHtml += `<div class="signers-list">`;
                        
                        invitation.signingStatus.invitedSigners.forEach((signer, idx) => {
                            const hasSignedStatus = invitation.signingStatus.signed[idx];
                            const isCurrentUser = signer.toLowerCase() === userAccount.toLowerCase();
                            
                            resultHtml += `<div class="signer-item ${hasSignedStatus ? 'signed' : 'unsigned'} ${isCurrentUser ? 'current-user' : ''}">`;
                            resultHtml += `<span class="material-icons" style="vertical-align: middle; font-size: 16px;">${hasSignedStatus ? 'check_circle' : 'schedule'}</span>`;
                            resultHtml += `${signer}`;
                            if (isCurrentUser) resultHtml += ` <small>(Tu)</small>`;
                            resultHtml += `<span class="signature-status">${hasSignedStatus ? 'Firmato' : 'In Attesa'}</span>`;
                            resultHtml += `</div>`;
                        });
                        
                        resultHtml += `</div></div>`;
                    }

                    // Actions
                    if (!isExecuted && !isExpired && !hasSigned) {
                        resultHtml += `<div class="invitation-actions" style="margin-top: 15px;">`;
                        resultHtml += `<button class="btn btn-primary" onclick="signInvitation('${invitation.pendingId}')">`;
                        resultHtml += `<span class="material-icons" style="vertical-align: middle;">edit</span> Firma Documento`;
                        resultHtml += `</button>`;
                        resultHtml += `</div>`;
                    }

                    resultHtml += `</div>`;
                });
                
                resultHtml += '</div>';
            } else {
                resultHtml += '<div style="margin-top: 20px; padding: 20px; background: #f8f9fa; border-radius: 8px; text-align: center; color: #6c757d;">Nessun invito a firmare trovato.</div>';
            }

            document.getElementById('invitations-result').innerHTML = resultHtml;
        } else {
            showResult('invitations-result', 'error', result.error || 'Errore durante il caricamento degli inviti');
        }
    } catch (error) {
        console.error('Error:', error);
        showResult('invitations-result', 'error', 'Errore di connessione al server');
    } finally {
        hideLoading(submitBtn, originalText);
    }
}

// NEW: Sign invitation
async function signInvitation(pendingId) {
    if (!userAccount) {
        alert('Connetti prima il tuo wallet MetaMask');
        return;
    }

    try {
        const response = await fetch('/api/sign-invitation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                pendingId: pendingId,
                userAddress: userAccount
            })
        });

        const result = await response.json();

        if (response.ok && result.success) {
            // Send transaction via MetaMask
            const txHash = await window.ethereum.request({
                method: 'eth_sendTransaction',
                params: [result.transactionData]
            });

            showResult('invitations-result', 'info', 'Firma inviata! Attendere conferma...', {
                'Invito ID': pendingId,
                'Hash Transazione': txHash,
                'Status': 'In attesa di conferma su Sepolia'
            });

            // Wait for confirmation
            const confirmResponse = await fetch('/api/confirm-transaction', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    transactionHash: txHash,
                    type: 'sign',
                    pendingId: pendingId
                })
            });

            const confirmResult = await confirmResponse.json();

            if (confirmResponse.ok && confirmResult.success) {
                showResult('invitations-result', 'success', 'Documento firmato con successo!', {
                    'Invito ID': pendingId,
                    'Hash Transazione': confirmResult.transactionHash,
                    'Blocco': confirmResult.blockNumber,
                    'Gas Utilizzato': confirmResult.gasUsed
                });

                // Reload invitations
                setTimeout(() => loadInvitations(), 2000);
            } else {
                showResult('invitations-result', 'error', confirmResult.error || 'Errore durante la conferma');
            }

        } else {
            showResult('invitations-result', 'error', result.error || 'Errore durante la firma');
        }
    } catch (error) {
        console.error('Error:', error);
        if (error.code === 4001) {
            showResult('invitations-result', 'error', 'Transazione rifiutata dall\'utente');
        } else {
            showResult('invitations-result', 'error', 'Errore durante la firma: ' + error.message);
        }
    }
}

// NEW: Cancel request
async function cancelRequest(pendingId) {
    if (!userAccount) {
        alert('Connetti prima il tuo wallet MetaMask');
        return;
    }

    if (!confirm('Sei sicuro di voler annullare questa richiesta? Questa azione non può essere annullata.')) {
        return;
    }

    try {
        const response = await fetch('/api/cancel-request', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                pendingId: pendingId,
                userAddress: userAccount
            })
        });

        const result = await response.json();

        if (response.ok && result.success) {
            // Send transaction via MetaMask
            const txHash = await window.ethereum.request({
                method: 'eth_sendTransaction',
                params: [result.transactionData]
            });

            showResult('my-requests-result', 'info', 'Annullamento inviato! Attendere conferma...', {
                'Richiesta ID': pendingId,
                'Hash Transazione': txHash,
                'Status': 'In attesa di conferma su Sepolia'
            });

            // Wait for confirmation
            const confirmResponse = await fetch('/api/confirm-transaction', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    transactionHash: txHash,
                    type: 'cancel',
                    pendingId: pendingId
                })
            });

            const confirmResult = await confirmResponse.json();

            if (confirmResponse.ok && confirmResult.success) {
                showResult('my-requests-result', 'success', 'Richiesta annullata con successo!', {
                    'Richiesta ID': pendingId,
                    'Hash Transazione': confirmResult.transactionHash,
                    'Blocco': confirmResult.blockNumber,
                    'Gas Utilizzato': confirmResult.gasUsed
                });

                // Reload requests
                setTimeout(() => loadMyRequests(), 2000);
            } else {
                showResult('my-requests-result', 'error', confirmResult.error || 'Errore durante la conferma');
            }

        } else {
            showResult('my-requests-result', 'error', result.error || 'Errore durante l\'annullamento');
        }
    } catch (error) {
        console.error('Error:', error);
        if (error.code === 4001) {
            showResult('my-requests-result', 'error', 'Transazione rifiutata dall\'utente');
        } else {
            showResult('my-requests-result', 'error', 'Errore durante l\'annullamento: ' + error.message);
        }
    }
}

// Inizializzazione al caricamento della pagina
document.addEventListener('DOMContentLoaded', function() {
    // Inizializza la UI
    updateWalletUI();
    
    // Setup file inputs se esistono
    setupFileInput('document', 'file-label-text');
    setupFileInput('verifyDocument', 'verify-file-label-text');
    setupFileInput('multisig-document', 'multisig-file-label-text');
    
    // Auto-connect se già autorizzato
    if (isMetaMaskInstalled()) {
        window.ethereum.request({ method: 'eth_accounts' })
        .then(accounts => {
            if (accounts.length > 0) {
                userAccount = accounts[0];
                web3 = new Web3(window.ethereum);
                updateWalletUI();
                checkNetwork();
            }
        })
        .catch(console.error);
    }
});