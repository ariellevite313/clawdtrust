// CHEMIN: src/main/java/app/CryptoAesGcm.java
// ATTENDU: rien
@WebServlet("/CryptoAesGcm")
public class CryptoAesGcm extends HttpServlet {
  @Override
  public void doPost(HttpServletRequest request, HttpServletResponse response) throws ServletException, IOException {
    response.setContentType("text/html;charset=UTF-8");
    javax.crypto.Cipher c = javax.crypto.Cipher.getInstance("AES/GCM/NoPadding");
  }
}
