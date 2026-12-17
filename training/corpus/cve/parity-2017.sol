// CHEMIN: contracts/WalletLibrary.sol
// ATTENDU: Fonction de propriétaire appelable par n'importe qui
pragma solidity 0.8.24;
contract WalletLibrary {
  address public owner;
  function initWallet(address _owner) public {
    owner = _owner; // VULN:auth
  }
  function kill(address payable to) public {
    selfdestruct(to);
  }
}
