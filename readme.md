# Document Notarization System
Document notarization Dapp for Ethereum blockchain

## Requirements
- `Node.js >= 16.0.0`
- npm (Node Package Manager)
- Metamask

## Installation
### 1. Clone the repository
```bash
git clone https://github.com/andreatms/dsbc
```
### 2. Install dependencies
```bash
npm install -y
```
### 3. Compile and Deploy the contract
Using the [Remix IDE](https://remix.ethereum.org)

Compile the contract
![compile_contract](images/compile_contract.png)

Deploy the contract
![deploy_contract](images/deploy_contract.png)

Save the ABI in th contracts folder as `DocNotABI.json`
###  

### 4. Configure the environment
``` bash
cp .env.example .env
```
Edit the `.env` file with your configurations:
```env
# Infura Configuration (for Sepolia network)
INFURA_PROJECT_ID=your_infura_project_id_here

# Contract Address - Sepolia
SEPOLIA_CONTRACT_ADDRESS=your_sepolia_contract_address_here

# Pinata IPFS Configuration
PINATA_API_KEY=your_pinata_api_key_here
PINATA_SECRET_API_KEY=your_pinata_secret_api_key_here
```



## Launch the application
##### Development Mode
```bash
npm run dev
```
##### Production Mode
```bash
npm start
```

  

The application will be available at: `http://localhost:3000`