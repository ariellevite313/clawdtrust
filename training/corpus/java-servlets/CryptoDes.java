// CHEMIN: src/main/java/app/CryptoDes.java
// ATTENDU: Algorithme de chiffrement faible
@WebServlet("/CryptoDes")
public class CryptoDes extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("DES/CBC/PKCS5Padding"); // VULN:crypto
  }
}
